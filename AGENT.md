# dashkit

Filament-inspired admin toolkit for AdonisJS v7, Inertia (React), and shadcn/Tailwind v4. A Resource is data: one declarative file per entity. The server builds JSON schemas (`FormSchema`, `TableSchema`, `NavSchema`). One generic React resolver renders them. Lucid and a remote REST API implement the same data-source interface, so CRUD does not change with the source.

## Layout

- `packages/dashkit/src` is the server half: schema builders, handlers, data sources, uploads, and the provider.
- `packages/dashkit/src/testing` is the `@tzelonpulse/dashkit/testing` export: assertions over table, form, and action schemas. It is public API for consumer tests, not a dashkit fixture.
- `packages/dashkit/src/client` is the client half. `tsc` prebuilds it to `dist/client` (JavaScript and `.d.ts`). Tailwind scans that output with `@source`.
- `packages/dashkit/src/shared` is pure code both halves import. Column formatting lives here.
- `apps/admin-example` is the reference app. Resource definitions are in `app/admin/resources`. Behavior is specified by `tests/functional` and `tests/browser`.
- `apps/api-example` is the REST service behind the ApiSource demo.
- Shape contracts live in `packages/dashkit/src/schema/types.ts`, `schema/table_types.ts`, `schema/nav_types.ts`, `actions.ts`, and `data_source/types.ts`. When a doc and a type disagree, the type wins.

## Docs

- [Documentation index](docs/README.md)
- [Getting started](docs/getting-started.md)
- [Theming](docs/theming.md)
- [Architecture](docs/architecture.md)
- [Resources](docs/resources.md)
- [Forms and fields](docs/forms.md)
- [Tables](docs/tables.md)
- [Custom components](docs/custom-components.md)
- [Actions](docs/actions.md)
- [Data sources](docs/data-sources.md)
- [Authorization](docs/authorization.md)
- [Navigation](docs/navigation.md)
- [Dashboards](docs/dashboard.md)
- [Custom pages](docs/pages.md)
- [File uploads](docs/uploads.md)
- [Running the tests](docs/testing.md)
- [Development](docs/development.md)
- [Lint and codebase health](docs/lint.md)
- [Releasing](docs/releasing.md)
- [Filament gap analysis](docs/filament-gap-analysis.md)
- [llms.txt](llms.txt)
