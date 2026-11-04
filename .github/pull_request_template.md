## Summary

## Test plan

- [ ] Layers: unit, functional, and browser tests are included where this change has that layer. A browser test covers the user flow; a functional test already covers status codes and props. A debounce uses fake timers.
- [ ] Type tests: a public generic API change has a no-cast fixture under `apps/admin-example/tests/types/`, compiled by typecheck, with an `AssertExact` check that rejects `any` and a `@ts-expect-error`.
- [ ] Both sources: a data change is tested on LucidSource and on ApiSource through the products stub. When a source cannot support the feature, this PR says so and a test asserts the documented error or fallback.
- [ ] Regression: for a bug fix, name the test that fails without the fix, run it on the parent commit, and paste the failing output.
- [ ] PRD acceptance criteria, each mapped to a named test:
  - AC: `path/to/file` — `test name`

Lint and boundary rules are proven by a documented probe run on the PR, never by committed lint fixtures. See `docs/testing.md`.
