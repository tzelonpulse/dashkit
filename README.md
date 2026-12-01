# @tzelonpulse/dashkit

Filament-inspired admin toolkit for AdonisJS v7, Inertia (React), and Tailwind v4. The client is prebuilt. Installing this package does not run a build.

## Install

The package is already built. Pin a tag. Never `#release/dist`.

```bash
pnpm add git+https://github.com/tzelonpulse/dashkit.git#v0.2.0
```

```json
"@tzelonpulse/dashkit": "git+https://github.com/tzelonpulse/dashkit.git#vX.Y.Z"
```

`npm install` and `yarn add` take that same URL. The repo is public, so the install needs no token. Upgrade by bumping the tag, then read `CHANGELOG.md`. See the repo's `docs/getting-started.md`.

`0.x` is not stable: a minor bump may break.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Tzelon Machluf.

## Wire

```ts
// adonisrc.ts
providers: [() => import('@tzelonpulse/dashkit/provider')],
commands: [() => import('@tzelonpulse/dashkit/commands')],
```

```ts
// start/routes.ts
router.dashkit({ prefix: '/admin', brand: 'My Admin', middleware: middleware.auth() })
```

```ts
// start/dashkit.ts
import dashkit from '@tzelonpulse/dashkit/services/main'
dashkit.register([PostResource])
```

```css
@import 'tailwindcss';
@import '@tzelonpulse/dashkit/theme.css';
@source '../../node_modules/@tzelonpulse/dashkit/dist/client';
```

```tsx
import { dashkitPages } from '@tzelonpulse/dashkit/client'
```

```ts
// vite.config.ts
resolve: { dedupe: ['react', 'react-dom', '@inertiajs/react'] }
```

Custom components can import shadcn primitives from `@tzelonpulse/dashkit/client/ui`. Module augmentation uses `@tzelonpulse/dashkit/types`.
