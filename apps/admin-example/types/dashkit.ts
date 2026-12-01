// fallow-ignore-file unused-file -- both tsconfigs include this file so declare module '@tzelonpulse/dashkit/types' applies without an import
/**
 * The one `@tzelonpulse/dashkit/types` augmentation. Both the server tsconfig and the
 * Inertia tsconfig include this file, so the two programs cannot drift.
 * The import keeps this an augmentation of the package module.
 */
import type {} from '@tzelonpulse/dashkit/types'

declare module '@tzelonpulse/dashkit/types' {
  interface CustomFields {
    color: { swatches: readonly string[] }
  }
  interface CustomColumns {
    color: Record<string, never>
    'score-icon': Record<string, never>
    vendor: Record<string, never>
  }
  interface CustomEntries {
    color: { swatches: readonly string[] }
    'pillar-summary': Record<string, never>
  }
}
