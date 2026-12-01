import type { NavSchema, TableSchema } from '../types.js';
interface ResourceIndexPageProps {
    table: TableSchema;
    nav?: NavSchema;
}
/** One generic list page for every resource. */
export default function ResourceIndexPage({ table, nav }: ResourceIndexPageProps): import("react").JSX.Element;
export {};
