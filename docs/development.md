# Development

The root `package.json` `pnpm.overrides` pins `@poppinss/utils` to `7.1.2` so the app key type matches the encryption driver. Drop the override when `pnpm --filter admin-example typecheck` still passes without it.
