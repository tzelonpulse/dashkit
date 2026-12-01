import type { ReactNode } from 'react';
import type { TableColumn, TableRow } from '../types.js';
export type CellRow = Pick<TableRow, 'id' | 'abilities' | 'actions'>;
export declare function renderCell(column: TableColumn, value: unknown, row: CellRow): ReactNode;
