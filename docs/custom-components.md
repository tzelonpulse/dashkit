# Custom fields, columns, and entries

Built-in field types and column kinds stay a closed union. An app adds a component by name. The name cannot collide with `text`, `boolean`, or any other built-in, because the node is always `type: 'custom'` or `kind: 'custom'`.

`registerDashkit` runs once in the Inertia entry, before `createInertiaApp`. It fills one map per kind. `NodeResolver` and the table look components up with `resolveField`, `resolveEntry`, and `resolveCell`. Nothing else reads the maps. Registering the same component again is a no-op. A different component under the same name throws. An unknown name renders the existing "Unknown node type" box, using the component name.

Custom components can use the vendored shadcn primitives from `@tzelonpulse/dashkit/client/ui` (`Tooltip`, `Badge`, `Button`, and the rest of that barrel). Importing them keeps one copy of the styles Tailwind already scans in `dist/client`.

```tsx
import { registerDashkit } from '@tzelonpulse/dashkit/client'

registerDashkit({
  fields: { color: ColorField },
  columns: { 'score-icon': ScoreIconCell, vendor: VendorCell, color: ColorCell },
  entries: { color: ColorEntry, 'pillar-summary': PillarSummaryEntry },
})
```

## One props type

The shared declaration is the `@tzelonpulse/dashkit/types` subpath (`package.json` `exports["./types"]`). `field.custom`, `column().custom`, and the component props types (`CustomFieldProps`, `CustomCellProps`, `CustomEntryProps`) all read it. Augment that module. Do not augment a deep file path. The augmentation specifier is `@tzelonpulse/dashkit/types`.

```ts
import type { CustomFieldProps } from '@tzelonpulse/dashkit/types'

declare module '@tzelonpulse/dashkit/types' {
  interface CustomFields {
    color: { swatches: readonly string[] }
  }
  interface CustomColumns {
    'score-icon': Record<string, never>
    vendor: Record<string, never>
  }
  interface CustomEntries {
    'pillar-summary': Record<string, never>
  }
}

export function ColorField({ value, props, onChange }: CustomFieldProps<'color'>) {
  // props.swatches is string[]
}
```

The admin example keeps that block in one file, `types/dashkit.ts`, and both the server tsconfig and the Inertia tsconfig include it. There is no second copy.

```ts
field.custom('color', 'brandColor', { swatches })
column('rating').custom('score-icon')
entry.custom('pillar-summary', 'pillars')
```

`props` is checked when the field or column is defined. It has to be plain JSON: no functions, class instances, `undefined`, or `Date`. Props are sent to the browser with the schema. Do not put secrets in them.

Props stay under `props`. They are not spread onto the node, so they cannot overwrite `key`, `value`, `visible`, or `validation`. Column props are stored once on the column. A row holds only that row's value.

A custom field is a normal field. `.reactive()`, `.visibleWhen()`, `.span()`, Vine hints, `collectValues`, submit, and server validation all use the field key. `promoteFileFields` only walks `type: 'file'`.

`entry.custom` is view-only. Create and edit omit it. On the view page, `entries.<component>` renders `field.custom('<component>')` and `entry.custom('<component>')`. A detail card is a `section` with those entries inside it.

## `.state()`

`.state(fn)` is available on every column and every view-page entry, built-in or custom. The function receives the raw source row: a Lucid model, or the API object. It must be synchronous and return plain JSON. It runs only for the rows of the current page, after `source.list`, so it cannot add a query. Anything it needs, including tenant names, has to already be on that row.

Without `.state()`, the cell or entry value is `resource.serialize`, as before.

```ts
column('rating').custom('score-icon').state((vendor) => ({
  score: vendor.riskProfileScore ?? null,
  tenants: vendor.tenantScores.map((tenant) => ({ name: tenant.tenantName, score: tenant.score })),
}))
column('name').custom('vendor').state((vendor) => ({
  name: vendor.publicData?.name ?? null,
  domain: vendor.domain,
}))
column('industry').state((vendor) => vendor.publicData?.industry ?? null)
```

The cell receives `{ value, row, column }`. `value` is this row's state. `column.props` is the column settings. `row` is `id`, `abilities`, and `actions`.

A `.state()` column is not sortable unless the resource passes the source key: `.sortable('riskProfileScore')`. `.sortable()` with no key throws at definition time. The table still echoes the column key, and the source receives the key you passed. Search stays the resource search. It does not gain a key from `.state()`.

## Nullable booleans

A plain `.boolean()` column is unchanged: a check or an x, with the words only in `aria-label`, and `null` drawn as the empty dash. The same default entry is a Yes/No badge, and `null` is empty. `.trueLabel()`, `.falseLabel()`, and `.nullLabel()` print that text. `.nullLabel()` or `.colors({ null })` is what turns null into its own state instead of the empty dash. `.colors()` uses the same color names and hex values as badge columns.

```ts
column('verified')
  .boolean()
  .trueLabel('Verified')
  .falseLabel('Unverified')
  .nullLabel('Unknown')
  .colors({ true: 'success', false: 'danger', null: 'gray' })
field
  .checkbox('verified')
  .nullable()
  .trueLabel('Verified')
  .falseLabel('Unverified')
  .nullLabel('Unknown')
  .colors({ true: 'success', false: 'danger', null: 'gray' })
```

`.nullable()` on a checkbox or toggle renders Yes / No / Unknown and submits `true`, `false`, or `null`. The ternary filter stays two-valued.

## Generators

`node ace make:dashkit:field Color`, `make:dashkit:column ScoreIcon`, and `make:dashkit:entry PillarSummary` write a component under `inertia/dashkit/`. Each stub imports `CustomFieldProps`, `CustomCellProps`, or `CustomEntryProps` and includes the `declare module` block commented out, so it typechecks before you augment. An existing file is left in place and the command exits 1. The same `writeNewFile` helper the other generators use does that.
