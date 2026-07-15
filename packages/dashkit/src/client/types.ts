import type { ComponentType, ReactNode } from 'react'
// Type-only imports from the server half — erased at compile time, so no
// server code ever reaches the browser bundle.
import type { FieldNode, LayoutNode, SchemaNode } from '../schema/types.ts'

export type {
  DatetimeNode,
  FieldNode,
  FormSchema,
  LayoutNode,
  OptionSpec,
  Operation,
  SchemaNode,
  SectionNode,
  SelectNode,
  TextNode,
  TextareaNode,
} from '../schema/types.ts'

export interface FieldProps {
  node: FieldNode
  value: unknown
  error?: string
  onChange: (value: unknown) => void
}

export interface LayoutProps {
  node: LayoutNode
  children: ReactNode
}

export interface NodeResolverProps {
  node: SchemaNode
  values: Record<string, unknown>
  errors: Record<string, string | undefined>
  onChange: (key: string, value: unknown) => void
}

export type FieldRegistry = Record<string, ComponentType<FieldProps>>
export type LayoutRegistry = Record<string, ComponentType<LayoutProps>>
