import type { ComponentType, ReactNode } from 'react'
// Type-only imports from the server half — erased at compile time, so no
// server code ever reaches the browser bundle.
import type { NavItem, NavSchema } from '../schema/nav_types.js'
import type { FieldNode, LayoutNode, PageSchema, SchemaNode } from '../schema/types.js'

export type {
  ActionSpec,
  CheckboxListNode,
  CheckboxNode,
  DateNode,
  DatetimeNode,
  NumberNode,
  CustomFieldNode,
  FieldNode,
  FileNode,
  FormSchema,
  HiddenNode,
  LayoutNode,
  OptionSpec,
  Operation,
  RadioNode,
  RelationSelectNode,
  RepeaterNode,
  ColumnCounts,
  FieldsetNode,
  GridNode,
  SchemaNode,
  TabNode,
  TabsNode,
  ToggleNode,
  SectionNode,
  SelectNode,
  TextNode,
  TextareaNode,
} from '../schema/types.js'

export type {
  ColumnSummary,
  FilterIndicator,
  FilterSpec,
  TableColumn,
  TableRow,
  TableSchema,
} from '../schema/table_types.js'
export type { FilterValue } from '../data_source/types.js'
export type { RelationSchema, RelationTab } from '../schema/relation_types.js'
export type { NavItem, NavSchema }
export type { PageSchema }
export type { DashboardSchema } from '../schema/widget_types.js'

export interface FieldProps {
  node: FieldNode
  value: unknown
  error?: string
  /** Full error map — repeaters slice it by path (`blocks.0.heading`) */
  errors?: Record<string, string | undefined>
  /** True on the view operation — renderers must disable their input */
  disabled?: boolean
  onChange: (value: unknown) => void
}

export interface LayoutProps {
  node: LayoutNode
  children: ReactNode
  errors: Record<string, string | undefined>
  display?: boolean
}

/** Read-only entry (infolist) rendering — no onChange, no errors */
export interface DisplayProps {
  node: FieldNode
  value: unknown
}

export interface NodeResolverProps {
  node: SchemaNode
  values: Record<string, unknown>
  errors: Record<string, string | undefined>
  disabled?: boolean
  /** Render read-only entries (infolist) instead of inputs */
  display?: boolean
  onChange: (key: string, value: unknown) => void
}

export type FieldRegistry = Record<string, ComponentType<FieldProps>>
export type LayoutRegistry = Record<string, ComponentType<LayoutProps>>
export type DisplayRegistry = Record<string, ComponentType<DisplayProps>>

/** Props an app page receives. `T` is the loader's return value. */
export type PageProps<T extends Record<string, unknown> = Record<string, never>> = {
  page: PageSchema
  nav?: NavSchema
} & T
