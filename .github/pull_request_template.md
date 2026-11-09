## Summary

## Changeset

- [ ] User-facing package changes include a changeset (`pnpm changeset`). An internal or docs-only change says so here.

## Test plan

- [ ] Layers: the lightest layer that can falsify the behavior. Browser tests cover a critical journey, not an edge case or copy text. Type fixtures use `AssertExact` and a `@ts-expect-error` when a public generic changes.
- [ ] Both sources: a data change is tested on LucidSource and on ApiSource through the products stub. When a source cannot support the feature, this PR says so and a test asserts the documented error or fallback.
- [ ] Regression: for a bug fix, name the test that fails without the fix, run it on the parent commit, and paste the failing output.
- [ ] Console: unexpected `console.error` / `console.warn` (and a browser page `console` error or `pageerror`) fail the test. Expected lines use `allowConsole(/pattern/)` and are listed here with the reason.
- [ ] One behavior per test. No committed `.pin()`. A skipped test links an issue.
- [ ] PRD acceptance criteria, each mapped to a named test:
  - AC: `path/to/file` — `test name`

Lint and boundary rules are proven by a documented probe run on the PR, never by committed lint fixtures. See `docs/testing.md`.
