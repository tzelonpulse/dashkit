import {
  RELATION_OPTIONS_LIMIT,
  type DataSource,
  type FilterValue,
  type ListParams,
  type Page,
  type RelationLookupOptions,
  type RelationOption,
} from './types.ts'

/** Query keys ApiSource already uses. A filter with one of these names cannot be forwarded. */
export const API_SOURCE_RESERVED_FILTER_KEYS = ['skip', 'limit', 'q', 'sort', 'dir'] as const

/**
 * Filter params ApiSource forwards on the query string. There is no query
 * builder: a callback receives this object.
 */
export type ApiFilterQuery = Record<string, FilterValue>

/**
 * API-backed DataSource — same contract as LucidSource, different guts (§2.5.3).
 *
 * Upstream REST conventions (what apps expose, e.g. api-example):
 *   GET    base?skip&limit&q&sort&dir  → { items: T[], total: number }
 *   GET    base/:id                    → T          (404 → find() returns null)
 *   POST   base                        → T
 *   PUT    base/:id                    → T
 *   DELETE base/:id
 *   GET    base/rel/:field?q           → { items: [{ value, label }] }
 *
 * Relation filters forward their values, including the reserved `_none`
 * token (`authorId=_none` or `authorId[]=_none`). `options` still calls
 * `/rel/:field` and ignores scope and label callbacks — those are Lucid-only.
 *
 * Real cross-dataset pagination: `total` comes from the upstream, so the
 * table paginates the WHOLE source — the thing Sushi-style emulation broke.
 */
export interface ApiRelationConfig {
  /** Primary key type. Defaults to integer. `_none` is reserved. */
  keyType?: 'integer' | 'string'
}

export interface ApiSourceConfig {
  /** Extra headers on every request (auth tokens etc.) */
  headers?: Record<string, string>
  /**
   * Keys the upstream `GET base/rel/:field` endpoint can look up.
   * A relation filter whose key is missing here fails at defineResource.
   */
  relations?: Record<string, ApiRelationConfig>
}

/**
 * Booleans are `true` / `false`. Arrays are repeated `key[]` params via
 * `append`, so a later value does not replace an earlier one.
 */
function appendFilters(url: URL, filters: Record<string, unknown> | undefined) {
  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      appendList(url, key, value)
      continue
    }
    if (typeof value === 'boolean') {
      url.searchParams.append(key, value ? 'true' : 'false')
      continue
    }
    if (typeof value === 'object') {
      appendRecord(url, key, value)
      continue
    }
    url.searchParams.append(key, String(value))
  }
}

function appendList(url: URL, key: string, values: unknown[]) {
  for (const item of values) {
    if (item === undefined || item === null || item === '') continue
    url.searchParams.append(`${key}[]`, String(item))
  }
}

function appendRecord(url: URL, key: string, value: object) {
  for (const [field, item] of Object.entries(value)) {
    if (item === undefined || item === null || item === '') continue
    const text = typeof item === 'boolean' ? (item ? 'true' : 'false') : String(item)
    url.searchParams.append(`${key}[${field}]`, text)
  }
}

export class ApiSource implements DataSource<Record<string, unknown>, ApiFilterQuery> {
  /** Type carrier for `QueryOf`. Not set at runtime. */
  declare readonly query?: ApiFilterQuery
  readonly reservedFilterKeys = API_SOURCE_RESERVED_FILTER_KEYS
  /**
   * One sort column. A group replaces the user's sort, including a
   * hand-edited URL that sends both. Null order is whatever the upstream
   * does. This source does not add `NULLS LAST`.
   */
  readonly groupReplacesSort = true

  constructor(
    private base: string,
    private config: ApiSourceConfig = {}
  ) {}

  async list(params: ListParams): Promise<Page<Record<string, unknown>>> {
    const { page, perPage, search, filters } = params
    const url = new URL(this.base)
    url.searchParams.set('skip', String((page - 1) * perPage))
    url.searchParams.set('limit', String(perPage))
    if (search) url.searchParams.set('q', search)
    // The group wins. The user's sort is not forwarded beside it.
    const sort = params.group ?? params.sort
    if (sort) {
      url.searchParams.set('sort', sort.key)
      url.searchParams.set('dir', sort.dir)
    }
    // `.query()` callbacks are Lucid-only. Values are forwarded for the
    // upstream to interpret. defineResource rejects filter keys that collide
    // with skip, limit, q, sort, or dir.
    appendFilters(url, filters)

    const payload = await this.request(url.toString())
    return {
      rows: (payload.items ?? []) as Record<string, unknown>[],
      total: Number(payload.total ?? 0),
      page,
      perPage,
    }
  }

  async find(id: string | number): Promise<Record<string, unknown> | null> {
    try {
      return await this.request(`${this.base}/${id}`)
    } catch {
      return null
    }
  }

  async create(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request(this.base, { method: 'POST', body: input })
  }

  async update(
    id: string | number,
    input: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    return this.request(`${this.base}/${id}`, { method: 'PUT', body: input })
  }

  async delete(id: string | number): Promise<void> {
    await this.request(`${this.base}/${id}`, { method: 'DELETE' })
  }

  /**
   * ApiSource is HasMany-only. BelongsToMany has no nested REST shape here,
   * so declaring one throws at boot instead of failing on the first attach.
   */
  manyToMany(relation: string): never {
    throw new Error(
      `ApiSource does not support many-to-many ("${relation}"). ApiSource is HasMany-only.`
    )
  }

  /**
   * relation-select and relation-filter options. The upstream does the
   * lookup (§8.2). Scope and label callbacks are Lucid-only, so `opts`
   * is ignored on purpose.
   */
  async options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]> {
    const limit = opts?.limit ?? RELATION_OPTIONS_LIMIT
    const url = new URL(`${this.base}/rel/${field}`)
    if (query) url.searchParams.set('q', query)
    url.searchParams.set('limit', String(limit))
    const payload = await this.request(url.toString())
    const items = (payload.items ?? []) as RelationOption[]
    return items.slice(0, limit)
  }

  /**
   * One request for every selected id. `404` means the upstream has no
   * batched label route, so the caller keeps the ids.
   */
  async optionLabels(
    field: string,
    values: string[],
    _opts?: RelationLookupOptions
  ): Promise<Map<string, string> | null> {
    if (values.length === 0) return new Map()
    const url = new URL(`${this.base}/rel/${field}/labels`)
    for (const id of values) url.searchParams.append('id', id)
    try {
      const payload = await this.request(url.toString())
      const labels = new Map<string, string>()
      for (const item of (payload.items ?? []) as RelationOption[]) {
        labels.set(String(item.value), item.label)
      }
      return labels
    } catch (error) {
      if (error instanceof Error && error.message.includes('responded 404')) return null
      throw error
    }
  }

  hasRelation(field: string): boolean {
    return Boolean(this.config.relations?.[field])
  }

  relationKeyType(field: string): 'integer' | 'string' {
    return this.config.relations?.[field]?.keyType ?? 'integer'
  }

  private async request(
    url: string,
    init: { method?: string; body?: Record<string, unknown> } = {}
  ): Promise<any> {
    const response = await fetch(url, {
      method: init.method ?? 'GET',
      headers: { 'content-type': 'application/json', ...this.config.headers },
      body: init.body ? JSON.stringify(init.body) : undefined,
    })

    if (!response.ok) {
      throw new Error(`ApiSource: ${init.method ?? 'GET'} ${url} responded ${response.status}`)
    }

    return response.json()
  }
}
