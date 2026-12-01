# Development

The root `package.json` `pnpm.overrides` pins `@poppinss/utils` to `7.1.2` so the app key type matches the encryption driver. Drop the override when `pnpm --filter admin-example typecheck` still passes without it.

The workspace `prepare` script compiles `@tzelonpulse/dashkit` on `pnpm install`. `pnpm --filter @tzelonpulse/dashkit dev` watches both builds into `dist`: the server (`tsc -p tsconfig.build.json --watch`) and the client (`tsc -p tsconfig.client.build.json --watch`). Those `tsc` commands are TypeScript 7 (`@typescript/native`). Vite and `node ace test` load `dist/client`. A client edit stays stale until that watch is running, or until you run `pnpm --filter @tzelonpulse/dashkit build`. The registry tarball builds in `prepack`. The git release tree has no `scripts`, so a git install does not run `prepack` either. Assembler and `ts-exec` still import the TypeScript 6 API. See [Lint and codebase health](lint.md#typescript-version).
