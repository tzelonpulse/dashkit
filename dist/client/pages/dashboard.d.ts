import type { DashboardSchema, NavSchema } from '../types.js';
interface DashboardPageProps {
    dashboard: DashboardSchema;
    nav?: NavSchema;
}
/** One generic dashboard for every registered stat. There is no per-app React. */
export default function DashboardPage({ dashboard, nav }: DashboardPageProps): import("react").JSX.Element;
export {};
