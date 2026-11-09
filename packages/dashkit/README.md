# @shiftsec/dashkit

Filament-inspired admin toolkit for AdonisJS v7, Inertia (React), and Tailwind v4. The client is prebuilt. Installing this package does not run a build.

## Install

The package is already built. Pin a tag. Never `#release/dist`.

```bash
pnpm add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0
```

```json
"@shiftsec/dashkit": "git+ssh://git@github.com/ShiftSec/dashkit.git#vX.Y.Z"
```

`npm install` and `yarn add` take that same URL. Upgrade by bumping the tag, then read `CHANGELOG.md`. HTTPS-only machines keep the `git+ssh` URL and run:

```bash
git config --global url."https://github.com/".insteadOf ssh://git@github.com/
```

CI and Docker use a read-only deploy key (`ssh-agent` or BuildKit `--ssh`). See the repo's `docs/getting-started.md`. GitHub Packages is a second channel and still needs a token.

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
