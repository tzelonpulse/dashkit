import { column, field } from '@tzelonpulse/dashkit'

/**
 * Typecheck fixture. `pnpm --filter admin-example typecheck` compiles it.
 * A wrong props shape and an unknown component name must fail.
 */
function customComponentTypes(): void {
  field.custom('color', 'brandColor', { swatches: ['#16a34a'] })
  column('rating').custom('score-icon')
  column('brandColor').custom('color', {})

  // @ts-expect-error swatches is a string array
  field.custom('color', 'brandColor', { swatches: 'green' })

  // @ts-expect-error unknown component
  field.custom('not-a-field', 'brandColor', {})

  // @ts-expect-error score-icon props are an empty object
  column('rating').custom('score-icon', { size: 4 })

  // @ts-expect-error unknown column component
  column('rating').custom('not-a-column')
}

void customComponentTypes
