# Releasing

`@shiftsec/dashkit` is an org package on GitHub Packages (`https://npm.pkg.github.com`). The first published version is `0.1.0`. This repo stays on `0.x` until the API is stable: a minor bump may break. There is no `1.0` freeze in this setup.

Publishing uses [Changesets](https://github.com/changesets/changesets) and `.github/workflows/release.yml`. The workflow's only token is `GITHUB_TOKEN`. It does not store a PAT or a GitHub App key. Its permissions are `contents: write` (the version commit, the tag, and the GitHub Release), `pull-requests: write` (the version PR), and `packages: write` (publish). Nothing else.

This page cannot change org or package settings. The checklist at the bottom is manual, and an org admin runs it after the first publish.

## Cut a change

From the repo root, for a user-facing package change:

```bash
pnpm changeset
```

Commit the file under `.changeset/` with the PR. The pull request template asks for one. A docs-only or internal change says so instead of adding a changeset.

The package version in git is `0.0.0` until the version PR below bumps it. The checked-in changeset is a **minor**, so that PR sets `0.1.0`.

## What merge does

`.github/workflows/release.yml` runs on every push to `master`.

- If `.changeset/` still has a change, the workflow opens or updates a pull request titled `chore: version packages`. That PR bumps `packages/dashkit/package.json`, rewrites `packages/dashkit/CHANGELOG.md`, and deletes the consumed changeset files. It does not publish.
- If `master` has no pending changesets (the version PR was just merged), the workflow runs `pnpm changeset publish`. `prepack` builds the package first. Changesets publishes to `npm.pkg.github.com` using `publishConfig.registry`, pushes the `vX.Y.Z` tag, and opens a GitHub Release with the changelog. A failed publish fails the workflow.

`pnpm pack` and `pnpm publish` run `prepack`. Installing the published tarball does not run a build. `src/` is not in the tarball.

## The version PR does not start CI by itself

GitHub does not run workflows for events that `GITHUB_TOKEN` creates. The version PR is opened by that token, so the required checks stay pending and the PR cannot merge.

Close the version PR and reopen it. That is a human event, and the test workflow runs. Do not add a PAT or a GitHub App to work around this.

## Install

Consumers add this `.npmrc` and install a range:

```
@shiftsec:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

```bash
pnpm add @shiftsec/dashkit@^0.1.0
```

Locally, `GITHUB_TOKEN` is a classic personal access token with `read:packages`. In GitHub Actions it is the workflow token with `packages: read`. A consumer repository's `GITHUB_TOKEN` can read a private package only after the grant in the checklist below. Wiring after install is in [Getting started](getting-started.md). Tailwind scans `node_modules/@shiftsec/dashkit/dist/client`.

## Upgrading

Stay on `0.x` until a `1.0` release says the API is stable. Until then a **minor** bump may change or remove exports, schema fields, or import paths. A patch bump should not. Read `packages/dashkit/CHANGELOG.md` for that version before upgrading, and bump the range on purpose (`pnpm add @shiftsec/dashkit@^0.2.0`) instead of floating past a minor you have not read.

`0.1.0` is the first publish. There is no previous package name to alias: imports are `@shiftsec/dashkit` and `@shiftsec/dashkit/*`.

## Manual post-publish checklist

An admin does this in GitHub after `0.1.0` exists under the org's Packages. This pull request cannot do it.

Recorded visibility: **private**.

GitHub only offers **internal** package visibility when the organization belongs to an enterprise. The org plan is not visible from this repo (`gh api orgs/ShiftSec` returns `plan: null`), so this setup does not assume internal is available. Private, plus the Actions grant below, is the setting to apply. If the package's visibility control also offers Internal, switch it to Internal and update this paragraph to say that is what was used.

1. Open the `@shiftsec/dashkit` package → **Package settings**.
2. Set visibility to **private** (or **internal** if that control is offered and the org plan includes it). Do not set public.
3. Under **Manage Actions access**, add the `shift-platform` repository with the **Read** role. That lets `ShiftSec/shift-platform` Actions install the package with `GITHUB_TOKEN` (`packages: read`), which is what backoffice CI needs. The publishing repo already has access because it published the package.
