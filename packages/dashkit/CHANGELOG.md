# @tzelonpulse/dashkit

## 0.2.1

### Patch Changes

- 92f1261: Keep the table search field focused when a list refetches. Search, filter, sort, group, and pagination visits preserve component state and scroll position, and reload only the table.
- 1166a2a: Build `@tzelonpulse/dashkit` with TypeScript 7. Runtime behavior is unchanged. Published `.js` and `.d.ts` differ from the TypeScript 6 emit only in quote style, import and union order, and `entry.custom`'s default type parameter printed as written (`K & string`).

## 0.2.0

### Minor Changes

- 21ea18f: License is Apache-2.0 (Copyright 2026 Tzelon Machluf). Install from the public git tag:
  
  ```bash
  pnpm add git+https://github.com/tzelonpulse/dashkit.git#v0.2.0
  ```
  
  Pin `#vX.Y.Z`. Never `#release/dist`. The repo is public, so the install needs no token.
- 21c152f: Add column summaries: `column().summarize([sum(), avg(), count()])`, computed over the filtered query on LucidSource. ApiSource does not support them yet.
- 6066856: Let a column opt into a toolbar visibility picker with `column().toggleable({ hiddenByDefault? })`. The choice is stored in the browser per resource. The server still sends every column.
- 7d467a7: Add a panel dashboard of stat widgets. `dashkit.dashboard([stat(...)])` renders at `GET :prefix`. Each widget resolves on its own, with a timeout, and a failure stays on that card.
- 1af22f2: Add tabs, grid, and fieldset layouts to forms and view pages. A tab with errors shows a dot, and a failed submit opens the first tab that has one. Inactive tabs stay mounted so their values submit.
- 21ea18f: **Breaking.** The package name is now `@tzelonpulse/dashkit`. The previous name is not published from this repo, and there is no alias or compatibility shim. Update every import, including `@tzelonpulse/dashkit/theme.css` and the Tailwind `@source` path. Consumers of the previous name must change the dependency and the imports together. The old install URL and the rename are in the Backoffice migration note in `docs/getting-started.md`. `v0.1.0` is not in this repo; install `v0.2.0`.
- 241658a: Group index-table rows with `groups: () => [group('status').label('Status').titleFrom(row => string)]`. The active group is `?group=` and an optional `groupDir=desc`.
- 86a2b83: Theme dashkit with CSS variables. Defaults now live in `@layer base`, so a later override wins. Importing `theme.css` switches `dark:` utilities from `prefers-color-scheme` to the `.dark` class for the whole app. If you relied on `dark:` following the OS, add `.dark` from `matchMedia('(prefers-color-scheme: dark)')` before paint (see the example's `partials/theme_prefs.edge`). Borders inside dashkit follow `--border`. Add a theme with `node ace make:dashkit:theme <name>`.

### Patch Changes

- 109e726: Date-range filters on LucidSource follow the app timezone on Postgres `timestamptz` columns. Bounds are offset-aware instants, so the database session time zone no longer shifts which rows match a day. `DateBound` is now `{ operator, at: DateTime }` instead of `{ operator, value: string }`.

## 0.1.0

### Minor Changes

- e9821f5: Initial release. Import specifiers are `@shiftsec/dashkit` and `@shiftsec/dashkit/*`. The client is prebuilt in `dist/client`.
