# Agent notes

Run `pnpm check` before pushing. It is `pnpm lint && pnpm fallow && pnpm typecheck`.

`pnpm lint` is oxlint with `--type-aware --deny-warnings`. Fetch from event handlers and derive state. Do not add `useEffect` or `useLayoutEffect`, including `React.useEffect` and `React.useLayoutEffect` through a namespace or default import. The only permanent allowlist is `packages/dashkit/src/client/relation_search.ts` (unmount cleanup). A new effect means editing `.oxlintrc.json` and saying why.

`pnpm fallow` audits the branch against `origin/master` and fails only on findings the branch introduces. `pnpm exec fallow architecture --boundaries` must stay at zero: client code may import server types and `packages/dashkit/src/shared`, never server runtime, and server code may not import the client.

Suppress a fallow finding only as `// fallow-ignore-next-line <rule> -- reason`. Details: `docs/lint.md`.
