# dashkit

Run `pnpm check` before pushing. It is `pnpm lint && pnpm fallow && pnpm typecheck`.

Do not add `useEffect` or `useLayoutEffect`, including `React.useEffect` and `React.useLayoutEffect` reached through a namespace or default import. Fetch from event handlers and derive state. The only permanent allowlist is `packages/dashkit/src/client/relation_search.ts`.

Client code may import server types and `src/shared`. It must not import server runtime. Server code must not import the client. `fallow architecture --boundaries` enforces that over the whole repo. `pnpm fallow` fails only on findings the branch introduces.

Suppress a fallow finding as `// fallow-ignore-next-line <rule> -- reason`. See `docs/lint.md`.
