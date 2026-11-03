import type { DataSource, ListParams, Page } from './types.ts'

/**
 * Pins a DataSource to one owner. Every read and write carries the foreign
 * key, and a row that belongs to someone else is treated as missing.
 * The inner source still decides what a filter means (a Lucid `where`, an
 * API query param).
 */
export class ScopedSource<T> implements DataSource<T> {
  constructor(
    private inner: DataSource<T>,
    private foreignKey: string,
    private ownerId: string | number
  ) {}

  list(params: ListParams): Promise<Page<T>> {
    // The foreign key is a plain value. Drop a callback on that key so a
    // child filter cannot replace the owner scope.
    const filterQueries = params.filterQueries ? { ...params.filterQueries } : undefined
    if (filterQueries) delete filterQueries[this.foreignKey]

    const next: ListParams = {
      ...params,
      filters: { ...params.filters, [this.foreignKey]: this.ownerId },
    }
    if (filterQueries && Object.keys(filterQueries).length > 0) next.filterQueries = filterQueries
    else delete next.filterQueries

    return this.inner.list(next)
  }

  async find(id: string | number): Promise<T | null> {
    const row = await this.inner.find(id)
    if (!row || !this.belongsToOwner(row)) return null
    return row
  }

  create(input: Record<string, unknown>): Promise<T> {
    return this.inner.create(this.withOwner(input))
  }

  async update(id: string | number, input: Record<string, unknown>): Promise<T> {
    await this.requireOwned(id)
    return this.inner.update(id, this.withOwner(input))
  }

  async delete(id: string | number): Promise<void> {
    await this.requireOwned(id)
    await this.inner.delete(id)
  }

  private withOwner(input: Record<string, unknown>): Record<string, unknown> {
    return { ...input, [this.foreignKey]: this.ownerId }
  }

  private async requireOwned(id: string | number): Promise<T> {
    const row = await this.find(id)
    if (!row) throw new Error(`ScopedSource: record "${id}" is outside this relation`)
    return row
  }

  private belongsToOwner(row: T): boolean {
    const value = (row as Record<string, unknown>)[this.foreignKey]
    return value !== undefined && value !== null && String(value) === String(this.ownerId)
  }
}
