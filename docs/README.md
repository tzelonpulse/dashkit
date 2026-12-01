# dashkit documentation

Dashkit is a Filament-inspired admin panel toolkit for **AdonisJS v7 + Inertia (React) + shadcn/Tailwind v4**.

The one idea everything follows from: **a Resource is data, not code.** You declare a resource in one file; the server builds JSON schemas (`FormSchema`, `TableSchema`, `NavSchema`); one generic React resolver renders them. There is no per-resource React, no per-resource controller, no per-resource route.

## Guides

- [Getting started](getting-started.md) — install `@tzelonpulse/dashkit` with `pnpm add git+https://github.com/tzelonpulse/dashkit.git#v0.2.0` (pin a tag, never `#release/dist`), then wire the provider/routes/CSS/pages and scaffold the first resource. Includes the Backoffice migration note.
- [Theming](theming.md) — override tokens, add a `data-theme` file with `make:dashkit:theme`, and use the `data-slot` hooks.
- [Releasing](releasing.md) — the git tag on `release/dist`, the version PR, and tag immutability.
- [Resources](resources.md) — `defineResource` anatomy: source, transformer, validator, nav, authorize, and how the seven CRUD pages derive from it.
- [Forms & fields](forms.md) — the 12 field types, section layout, server-side `visibleWhen`, reactive round-trips, and derived validation hints.
- [Tables](tables.md) — columns, sorting, search, filters, grouping, pagination, and row selection; all server-driven and URL-addressable.
- [Custom components](custom-components.md) — `field.custom`, `column().custom`, `entry.custom`, `registerDashkit`, and `.state()`.
- [Actions](actions.md) — plain / confirm / modal-form / bulk actions, prebuilt `actions.delete()` / `actions.bulkDelete()`, the `ActionContext` handlers receive, and the JSON `ActionResult` contract.
- [Data sources](data-sources.md) — the `DataSource` interface; `LucidSource` (ORM) and `ApiSource` (remote REST) drive identical CRUD; writing your own.
- [Authorization](authorization.md) — the `authorize` hook, `bouncerPolicy`, the ability vocabulary, and where enforcement happens.
- [Navigation](navigation.md) — sidebar groups, sort order, live badges, brand.
- [Dashboards](dashboard.md) — `dashkit.dashboard`, `stat`, per-widget errors, and `make:dashkit:widget`.
- [Custom pages](pages.md) — `definePage`, `PanelPage`, authorization, `url()`, and `make:dashkit:page`.
- [File uploads](uploads.md) — the upload-first/token/promote lifecycle that keeps file fields JSON-safe.
- [Architecture](architecture.md) — **read this to understand how the library works**: schema contracts, the request/render flow, every HTTP endpoint, the client registries, and extension points.
- [Running the tests](testing.md) — commands per layer, how to choose a layer, and the nine ground rules.
- [Development](development.md) — the `@poppinss/utils` pin, and the dev watch for the server and client builds.
- [Lint and codebase health](lint.md) — `pnpm lint`, `pnpm fallow`, `pnpm check`, the effect ban, and boundary zones.

## Reference

- [Filament gap analysis](filament-gap-analysis.md) — researched feature map vs Filament v5; doubles as the roadmap.

[AGENT.md](../AGENT.md) is the short map of the repo and these docs.

## Orientation for agents

- The library lives in `packages/dashkit` — server half in `src/`, client half prebuilt from `src/client/` into `dist/client`. Tailwind scans `dist/client`.
- `apps/admin-example` is the reference consumer: `app/admin/resources/*.ts` are complete, working resource definitions exercising every feature; its `tests/functional/dashkit/` and `tests/browser/` suites are executable specifications of behavior.
- `apps/api-example` is the remote REST service behind the `ApiSource` demo resource.
- Contracts are TypeScript-first: `packages/dashkit/src/schema/types.ts` (FormSchema/nodes), `schema/table_types.ts` (TableSchema), `schema/nav_types.ts`, `actions.ts`, `data_source/types.ts`. When docs and types disagree, the types win.
