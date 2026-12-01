---
"@tzelonpulse/dashkit": minor
---

**Breaking.** The package name is now `@tzelonpulse/dashkit`. The previous name is not published from this repo, and there is no alias or compatibility shim. Update every import, including `@tzelonpulse/dashkit/theme.css` and the Tailwind `@source` path. Consumers of the previous name must change the dependency and the imports together. The old install URL and the rename are in the Backoffice migration note in `docs/getting-started.md`. `v0.1.0` is not in this repo; install `v0.2.0`.
