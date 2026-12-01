import type { ResourceDefinition } from '../define_resource.ts';
import type { FilterIndicator, TableEmptyState } from './table_types.ts';
/**
 * Plain data for the client. Present only when the source reports
 * `total === 0`. An empty page past the last row keeps `total` above zero
 * and gets nothing here. `filtered` reuses the chip list: a non-empty
 * search, or one removable indicator. A `.removable(false)` chip does not
 * count, because Reset cannot clear it.
 */
export declare function resolveEmptyState<T>(resource: ResourceDefinition<T>, total: number, search: string | null, indicators: readonly FilterIndicator[]): TableEmptyState | undefined;
