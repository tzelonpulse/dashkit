export interface NavItem {
  label: string
  url: string
  group?: string
  /** Server-computed each render (e.g. a pending count) */
  badge?: string | number
}

export interface NavSchema {
  brand: string
  items: NavItem[]
}
