# Forms & fields

The resource's `form: () => FormDef[]` declares the create/edit/view UI. The server compiles it (plus the record and validator) into a `FormSchema` JSON; the client's `NodeResolver` maps each node to a shadcn component. The **same definition** renders three ways: editable form (create/edit), and a read-only infolist (view).

## Field types

```ts
import { field, fieldset, grid, repeater, section, tab, tabs } from '@tzelonpulse/dashkit'
```

| Factory | Renders as | Value | Extra chainables |
|---|---|---|---|
| `field.text(key)` | Input | string | — |
| `field.number(key)` | number input | number | — |
| `field.textarea(key)` | Textarea | string | — |
| `field.select(key)` | Select | string | `.options([{value,label}])` |
| `field.date(key)` | date input | `YYYY-MM-DD` string \| null | — |
| `field.datetime(key)` | datetime-local input | ISO-ish string \| null | — |
| `field.relation(key)` | async-search combobox | related id | `.searchable()` `.minChars(n)` `.debounceMs(ms)` — see below |
| `field.file(key)` | file picker + preview | upload token or permanent key (string) \| null | `.accept(mimes[])` `.maxSizeKb(n)` — see [uploads](uploads.md) |
| `field.checkbox(key)` | inline checkbox | boolean | — |
| `field.toggle(key)` | switch | boolean | — |
| `field.radio(key)` | radio group | string | `.options([...])` |
| `field.checkboxList(key)` | checkbox list | array of option values | `.options([...])` |
| `field.hidden(key)` | nothing (value rides form state and submits) | anything JSON-safe | — |
| `repeater(key, children)` | add/remove/reorder row cards | array of row objects | `.min(n)` `.max(n)` `.reorderable()` `.itemLabel(field, fallback)` |

Common chainables on every field: `.label('…')` (default: humanized key — camelCase and snake_case both split), `.span(n)` (grid columns inside a section), `.reactive()`, `.visibleWhen(get => …)`. Field factories take a literal name, so `field.number('min')` has key `'min'`. `field.number` and `field.date` are also the fields a form filter accepts, along with text, select, and checkbox. `.default(value)` on a field is read by form filters only.

## Layout

```ts
form: () => [
  tabs([
    tab('Content', [
      field.text('title'),
      field.textarea('body'),
    ]),
    tab('Settings', [
      grid({ columns: { sm: 1, md: 2 } }, [
        field.select('status').options(statusOptions),
        field.select('visibility').options(visibilityOptions),
      ]),
      fieldset('SEO', [field.text('slug'), field.text('metaDescription')]),
    ]),
  ]),
  section('Notes', { columns: 2 }, [
    field.text('note').span(2),
  ]),
  repeater('blocks', [ /* row template fields */ ])
    .label('Content blocks').max(20).reorderable().itemLabel('heading', 'Block'),
]
```

`section(label, { columns?, key? }, children)` renders a Card. `tabs([tab(label, children, options?)], { key? })`, `grid({ columns, key? }, children)`, and `fieldset(label, children, { key?, columns? })` are the other layouts. Keys default to `slugify(label)`. A keyless `grid()` is `grid-<index>` among the grids in its parent. A keyless `tabs()` is `tabs-<index>` from one counter for the whole form, in declared order, so tabs in different parents and tabs nested inside a tab do not share a key. The same explicit tabs key twice throws `duplicate tabs key "…"`. The built key is not written back onto the definition. `tab()` accepts an optional Lucide `icon` and a `badge`.

`columns` is a number or `{ default?, sm?, md?, lg?, xl? }`. A missing breakpoint copies the one below it, and an omitted default is 1. The same helper lays out sections, grids, and fieldsets. `.span(n)` is clamped to the column count at each breakpoint, so `span(2)` in a one-column grid does not open a second column.

Inactive tabs stay mounted and hidden (`forceMount` plus `hidden`). Their values are in the form state and are submitted. A tab whose fields have errors shows a dot. On a failed submit, if the active tab has no errors, the form switches to the first tab in declared order that does. The choice lives in page state, so a reactive reload keeps the tab you were on.

Fields must not set a native `required` attribute. They use `aria-invalid` and `maxLength`. A native `required` control inside a hidden tab blocks submit with "invalid form control is not focusable".

A layout with no remaining children is omitted. That includes an empty tab, and a `tabs` whose tabs were all omitted. `buildForm` throws `duplicate field key "…" in form()` when two fields share a key. Repeater templates are their own scope, so a row field may reuse a parent key. It throws `duplicate layout key "…" in form()` when two layouts in the same parent share a key.

The same nodes render on the view page. Layout nodes never carry a `value`.

## Visibility & reactivity — the core mechanic

Conditional logic lives **on the server**, as real closures — never shipped to the browser:

```ts
field.select('status').options(statusOptions).reactive(),
field.datetime('publishedAt')
  .visibleWhen((get) => get('status') === 'published'),
```

- `visibleWhen(get => boolean)` is evaluated every time the schema is built. `get(key)` reads the current form state (falling back to the record's values).
- `.reactive()` marks a field so that changing it triggers `router.reload({ only: ['schema'], data: currentValues })` — a light Inertia partial reload. The server re-evaluates every `visibleWhen` against the in-flight values and returns a fresh schema. Local form state survives the swap.

Cost: one JSON round-trip per reactive change. Keep `.reactive()` on discrete inputs (selects, toggles); avoid it on free-text fields.

## Validation

The resource `validator` (VineJS) is the **single authority** — the server always validates on submit. From it, dashkit derives advisory client hints (`required`, `minLength`, `maxLength`, `min`, `max`, `pattern`) via Vine's official `toJSONSchema()`, so fields show required markers and maxlength caps without a second schema.

- Raw `vine.object({...})` or pre-compiled `vine.compile(...)` both work.
- Repeater rows validate through `vine.array(vine.object({...}))`; errors come back path-keyed (`blocks.0.heading`) and dashkit surfaces each on the right row's field.
- Gotchas: a form always submits **all** keys, so a nullable-but-omittable field needs `.nullable().optional()`; `vine.date()` custom formats need dayjs-escaped literals (`'YYYY-MM-DD[T]HH:mm'` for datetime-local values).

## relation-select

The async relation field never joins — it asks the source two questions:

```ts
field.relation('authorId').label('Author').searchable()
```

1. **Search**: typing hits `GET :prefix/:resource/rel/authorId?q=…` → `source.options(field, query)` (SQL `whereILike` for Lucid, upstream query for APIs). The client never filters (`shouldFilter={false}`) — options never ship in bulk.
2. **Display**: at schema build time the server resolves `valueLabel` via `source.optionLabel(field, value)`, so first paint shows "Jordan Vaz", never `7`.

`LucidSource` needs to know the related model per field — see [data-sources](data-sources.md#relations).

## Repeaters

The repeater's value is a **clean indexed array** of row objects — no synthetic ids ever serialize. React row identity uses sidecar keys held purely in component state, so reordering can't corrupt values. Row edits are pure client state (no server chatter until submit). Persistence is the source's decision — the reference setup stores a JSON column via Lucid `prepare`/`consume`.

## View mode (infolist)

The same definition renders the `GET /:resource/:id` page as formatted read-only entries: selects/radios show the option **label** as a badge, booleans show Yes/No badges, checkbox-lists show label chips, relations show `valueLabel`, files show the image preview, repeaters show row cards, hidden fields show nothing.

## Custom fields and view entries

`field.custom('color', 'brandColor', props)` is `type: 'custom'`. The component name is not a built-in type. Props are plain JSON under `props`. Declare them with `declare module '@tzelonpulse/dashkit/types'`. On the view page the matching entry is `entries.color`. `entry.custom('pillar-summary', 'pillars')` is view-only and can sit in a section. `.state(fn)` replaces the view value with plain JSON from the raw record. Create and edit keep the serialized value. See [Custom components](custom-components.md).

## Nullable checkbox and toggle

`.nullable()` renders Yes / No / Unknown and submits `true`, `false`, or `null`. The view entry stays a Yes/No badge, and null stays empty, until `.trueLabel()`, `.falseLabel()`, `.nullLabel()`, or `.colors()` opt into visible text, the Unknown state, and colors.
