import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import type { DataSource, ListParams, Page } from './types.ts'

export interface LucidSourceConfig {
  /** Columns free-text search applies to */
  searchable?: string[]
}

export class LucidSource<M extends LucidModel> implements DataSource<InstanceType<M>> {
  constructor(
    private model: M,
    private config: LucidSourceConfig = {}
  ) {}

  async list(params: ListParams): Promise<Page<InstanceType<M>>> {
    const { page, perPage, sort, filters, search } = params
    const query = this.model.query()

    if (search && this.config.searchable?.length) {
      query.where((builder) => {
        for (const column of this.config.searchable!) {
          builder.orWhereILike(column, `%${search}%`)
        }
      })
    }

    if (filters) {
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null) {
          query.where(key, value as string | number | boolean)
        }
      }
    }

    if (sort) {
      query.orderBy(sort.key, sort.dir)
    }

    const result = await query.paginate(page, perPage)

    return {
      rows: result.all() as InstanceType<M>[],
      total: result.total,
      page,
      perPage,
    }
  }

  async find(id: string | number): Promise<InstanceType<M> | null> {
    const row = await this.model.find(id)
    return row as InstanceType<M> | null
  }

  async create(input: Record<string, unknown>): Promise<InstanceType<M>> {
    const row = await this.model.create(input as Parameters<M['create']>[0])
    return row as InstanceType<M>
  }

  async update(id: string | number, input: Record<string, unknown>): Promise<InstanceType<M>> {
    const row: LucidRow = await this.model.findOrFail(id)
    row.merge(input)
    await row.save()
    return row as InstanceType<M>
  }

  async delete(id: string | number): Promise<void> {
    const row = await this.model.findOrFail(id)
    await row.delete()
  }
}
