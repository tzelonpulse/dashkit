# @shiftsec/dashkit

Filament-inspired admin toolkit for AdonisJS v7, Inertia (React), and Tailwind v4. The client is prebuilt. Installing this package does not run a build.

## Install

`.npmrc`:

```
@shiftsec:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Locally, `GITHUB_TOKEN` is a classic personal access token with `read:packages`. In GitHub Actions it is the workflow token with `packages: read`, and the repository must be granted access on the package (Manage Actions access). See the repo's `docs/releasing.md`.

```bash
pnpm add @shiftsec/dashkit@^0.1.0
```

`0.x` is not stable: a minor bump may break.

## Wire

```ts
// adonisrc.ts
providers: [() => import('@shiftsec/dashkit/provider')],
commands: [() => import('@shiftsec/dashkit/commands')],
```

```ts
// start/routes.ts
router.dashkit({ prefix: '/admin', brand: 'My Admin', middleware: middleware.auth() })
```

```ts
// start/dashkit.ts
import dashkit from '@shiftsec/dashkit/services/main'
dashkit.register([PostResource])
```

```css
@import 'tailwindcss';
@import '@shiftsec/dashkit/theme.css';
@source '../../node_modules/@shiftsec/dashkit/dist/client';
```

```tsx
import { dashkitPages } from '@shiftsec/dashkit/client'
```

```ts
// vite.config.ts
resolve: { dedupe: ['react', 'react-dom', '@inertiajs/react'] }
```

Custom components can import shadcn primitives from `@shiftsec/dashkit/client/ui`. Module augmentation uses `@shiftsec/dashkit/types`.
