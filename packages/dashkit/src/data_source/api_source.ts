import type { DataSource, ListParams, Page, RelationOption } from './types.ts'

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
 * Real cross-dataset pagination: `total` comes from the upstream, so the
 * table paginates the WHOLE source — the thing Sushi-style emulation broke.
 */
export interface ApiSourceConfig {
  /** Extra headers on every request (auth tokens etc.) */
  headers?: Record<string, string>
}

export class ApiSource implements DataSource {
  constructor(
    private base: string,
    private config: ApiSourceConfig = {}
  ) {}

  async list(params: ListParams): Promise<Page<Record<string, unknown>>> {
    const { page, perPage, sort, search, filters } = params
    const url = new URL(this.base)
    url.searchParams.set('skip', String((page - 1) * perPage))
    url.searchParams.set('limit', String(perPage))
    if (search) url.searchParams.set('q', search)
    if (sort) {
      url.searchParams.set('sort', sort.key)
      url.searchParams.set('dir', sort.dir)
    }
    // filters are intent: forwarded as plain query params for the upstream
    // to interpret (avoid filter keys colliding with skip/limit/q/sort/dir)
    for (const [key, value] of Object.entries(filters ?? {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
    }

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

  /** relation-select options — the upstream does the lookup it can do (§8.2) */
  async options(field: string, query: string): Promise<RelationOption[]> {
    const url = new URL(`${this.base}/rel/${field}`)
    if (query) url.searchParams.set('q', query)
    const payload = await this.request(url.toString())
    return (payload.items ?? []) as RelationOption[]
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
