import type { LayoutProps } from '../types.js'

/** The body of one tab. Triggers live on `TabsLayout`. */
export function TabLayout({ children }: LayoutProps) {
  return <div className="flex flex-col gap-6">{children}</div>
}
