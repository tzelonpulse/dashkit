import type { ComponentType } from 'react'
import type {
  CustomCellProps,
  CustomColumns,
  CustomEntries,
  CustomEntryProps,
  CustomFieldProps,
  CustomFields,
} from '@tzelonpulse/dashkit/types'
import { registerComponents, resolveComponent } from '#shared/component_registry'

/**
 * Call once in the app entry, before `createInertiaApp`. There is no React
 * context and no per-render merge. The same component again is a no-op.
 * A different component under the same name throws.
 */
export function registerDashkit(components: {
  fields?: { [K in keyof CustomFields]?: ComponentType<CustomFieldProps<K & string>> }
  columns?: { [K in keyof CustomColumns]?: ComponentType<CustomCellProps<K & string>> }
  entries?: { [K in keyof CustomEntries]?: ComponentType<CustomEntryProps<K & string>> }
}): void {
  registerComponents('field', components.fields as Record<string, object> | undefined)
  registerComponents('column', components.columns as Record<string, object> | undefined)
  registerComponents('entry', components.entries as Record<string, object> | undefined)
}

export function resolveField(
  component: string
): ComponentType<CustomFieldProps<string>> | undefined {
  return resolveComponent('field', component) as
    | ComponentType<CustomFieldProps<string>>
    | undefined
}

export function resolveEntry(
  component: string
): ComponentType<CustomEntryProps<string>> | undefined {
  return resolveComponent('entry', component) as
    | ComponentType<CustomEntryProps<string>>
    | undefined
}

export function resolveCell(
  component: string
): ComponentType<CustomCellProps<string>> | undefined {
  return resolveComponent('column', component) as
    | ComponentType<CustomCellProps<string>>
    | undefined
}
