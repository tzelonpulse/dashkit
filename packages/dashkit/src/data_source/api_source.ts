import type { DataSource, ListParams, Page } from './types.ts'

/**
 * API-backed DataSource — same contract as LucidSource, different guts.
 *
 * POC status: compile-proof stub shaped against DummyJSON-style endpoints
 * (`skip`/`limit` pagination, `total` in the payload). Not yet exercised by
 * the UI; exists to prove the DataSource contract holds for non-Lucid rows.
 */
export interface ApiSourceConfig {
  /** Maps a list response payload to rows + total */
  parseList?: (payload: any) => { rows: Record<string, unknown>[]; total: number }
}

export class ApiSource implements DataSource {
  constructor(
    private base: string,
    private config: ApiSourceConfig = {}
  ) {}

  async list(params: ListParams): Promise<Page<Record<string, unknown>>> {
    const { page, perPage, search } = params
    const url = new URL(this.base)
    url.searchParams.set('skip', String((page - 1) * perPage))
    url.searchParams.set('limit', String(perPage))
    if (search) url.searchParams.set('q', search)

    const payload = await this.request(url.toString())
    const parse =
      this.config.parseList ??
      ((body: any) => ({ rows: body.items ?? body.products ?? [], total: body.total ?? 0 }))
    const { rows, total } = parse(payload)

    return { rows, total, page, perPage }
  }

  async find(id: string | number): Promise<Record<string, unknown> | null> {
    try {
      return await this.request(`${this.base}/${id}`)
    } catch {
      return null
    }
  }

  async create(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request(`${this.base}/add`, { method: 'POST', body: input })
  }

  async update(id: string | number, input: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request(`${this.base}/${id}`, { method: 'PUT', body: input })
  }

  async delete(id: string | number): Promise<void> {
    await this.request(`${this.base}/${id}`, { method: 'DELETE' })
  }

  private async request(
    url: string,
    init: { method?: string; body?: Record<string, unknown> } = {}
  ): Promise<any> {
    const response = await fetch(url, {
      method: init.method ?? 'GET',
      headers: { 'content-type': 'application/json' },
      body: init.body ? JSON.stringify(init.body) : undefined,
    })

    if (!response.ok) {
      throw new Error(`ApiSource: ${init.method ?? 'GET'} ${url} responded ${response.status}`)
    }

    return response.json()
  }
}
