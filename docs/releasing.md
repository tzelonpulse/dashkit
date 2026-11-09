# Releasing

`@shiftsec/dashkit` ships on two channels from one `pnpm pack` tarball.

- **Git is the primary install.** After a publish, the Release workflow pushes the built package to the root of the `release` branch and creates an annotated tag `vX.Y.Z`. Consumers pin that tag. No registry token.
- **GitHub Packages is the second channel** (`https://npm.pkg.github.com`). It stays. Dropping it is a later change. It still needs a `read:packages` token.

The first published version is `0.1.0`. This repo stays on `0.x` until the API is stable: a minor bump may break. There is no `1.0` freeze in this setup.

Publishing uses [Changesets](https://github.com/changesets/changesets) and `.github/workflows/release.yml`. The workflow's only token is `GITHUB_TOKEN`. It does not store a PAT or a GitHub App key.

Permissions sit on the jobs, not on the workflow:

- `release` (version PR or `pnpm changeset publish`): `contents: write`, `pull-requests: write`, `packages: write`.
- `release-branch` (the git tag and the `release` branch): `contents: write` only.

Nothing else. The `release-branch` job does not inherit `packages: write` or `pull-requests: write`.

Install, pin, upgrade, and the CI / Docker deploy-key snippets are in [Getting started](getting-started.md#1-install).

## Cut a change

From the repo root, for a user-facing package change:

```bash
pnpm changeset
```

Commit the file under `.changeset/` with the PR. The pull request template asks for one. A docs-only or internal change says so instead of adding a changeset.

The package version in git is `0.0.0` until the version PR below bumps it. The checked-in changeset for the first publish was a **minor**, so that PR set `0.1.0`.

## What merge does

`.github/workflows/release.yml` runs on every push to `master`.

- If `.changeset/` still has a change, the `release` job opens or updates a pull request titled `chore: version packages`. That PR bumps `packages/dashkit/package.json`, rewrites `packages/dashkit/CHANGELOG.md`, and deletes the consumed changeset files. It does not publish, and it does not move `release`.
- If `master` has no pending changesets (the version PR was just merged), the `release` job runs `pnpm changeset publish`. `prepack` builds the package first. Changesets publishes to `npm.pkg.github.com` using `publishConfig.registry` and opens a GitHub Release. A failed publish fails the workflow. Changesets tags the **master** commit `@shiftsec/dashkit@X.Y.Z` (that is the tag `0.1.0` already has). That tag is the monorepo commit. It is not an installable package root.
- When that publish sets `outputs.published` to `true`, the `release-branch` job runs. It packs `packages/dashkit` with `pnpm pack`, rewrites the manifest (see below), commits the tree to `release`, and creates the annotated install tag `vX.Y.Z`.

`pnpm pack` and `pnpm publish` run `prepack`. Installing the git tag does not: the release manifest has no `scripts`. `src/` is not in the tree. The git tag and the GitHub Packages tarball are separate `pnpm pack` runs of the same commit, so their `dist` bytes can differ.

## The release branch

`scripts/build-release-tree.mjs` builds the tree. The release job and the git-install smoke both call it.

The tree is the `pnpm pack` tarball extracted at the repo root, then the manifest is rewritten:

- `name` stays `@shiftsec/dashkit`. `version`, `exports`, `dependencies`, and `peerDependencies` stay.
- `scripts` and `devDependencies` are deleted. Yarn Berry runs `prepack` on a git dependency, and the source manifest's `prepack` is `pnpm run build`.
- `repository.directory` is deleted. The `source` condition is removed from `imports["#shared/*"]`, because `src/` is not shipped.
- There is no `workspace:` dependency. `pnpm pack` has already rewritten those.
- There is no `.github/` and no `src/`. A workflow file on `release` would run on every push to that branch.

The first commit on `release` is an orphan, so none of `master` is in its history. Every later release is a normal commit whose parent is the previous release. The commit message is `release: v<version> (from <master sha>)`. The push is a fast-forward. The script never force-pushes, so the branch can be protected.

## Tags

The install tag is the annotated tag `v<version>` on that release commit. `package.json` `"version"` on the tagged commit is `<version>` (the tag without the `v`).

Tags are created once and never moved.

- If `v<version>` already points at the same tree, the job exits successfully and does not push.
- If it points at a different tree, the job fails. The tag stays where it was.

pnpm and npm lockfiles record the resolved commit. Moving a tag would break every consumer lockfile. A tag ruleset on `v*` (no updates, no deletes) is the matching admin control. See the checklist below.

`vX.Y.Z` is not the Changesets tag. `@shiftsec/dashkit@X.Y.Z` stays on the master commit that published to GitHub Packages. Install from `vX.Y.Z`.

## Backfill v0.1.0

`0.1.0` was published from `597e1a8ae1a3bd00987ba0fc94f84bd0afea2f78` (the version PR merge, `597e1a8`) before this workflow grew a `release` branch. Backfill once, after the tag ruleset, the branch ruleset, and the deploy key exist. Do not run it from a laptop.

Run **Release** → **Run workflow** on `master`, and set the `ref` input to `597e1a8ae1a3bd00987ba0fc94f84bd0afea2f78`. The workflow only accepts `workflow_dispatch` from `master`. `ref` must be a hex commit SHA that is already an ancestor of `origin/master`. The job resolves it to the full 40-character SHA before checkout. A branch name, a tag name, or a commit that is not on `master` fails the job, so unreviewed code cannot become a `v*` tag. The dispatch checks out that commit, packs it, and creates `release` plus the annotated tag `v0.1.0`. It does not publish to GitHub Packages again.

Build that commit, not the current tip of `master`. `master` has moved, so a dispatch of today's tree would be a different `0.1.0` and the job would fail because `v0.1.0` cannot move. Running the dispatch again, once the tag already points at the `597e1a8ae1a3bd00987ba0fc94f84bd0afea2f78` tree, is a no-op.

## The version PR does not start CI by itself

GitHub does not run workflows for events that `GITHUB_TOKEN` creates. The version PR is opened by that token, so the required checks stay pending and the PR cannot merge.

Close the version PR and reopen it. That is a human event, and the test workflow runs. Do not add a PAT or a GitHub App to work around this.

A tag this workflow pushes with `GITHUB_TOKEN` also does not start other workflows.

## Install

The dependency, in every environment:

```json
"@shiftsec/dashkit": "git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0"
```

Pin `#vX.Y.Z`. Never `#release`. HTTPS-only machines keep that URL and run:

```bash
git config --global url."https://github.com/".insteadOf ssh://git@github.com/
```

CI and Docker use the read-only deploy key. Copy-paste for `ssh-agent` and BuildKit `--ssh` is in [Getting started](getting-started.md#ci-and-docker-installs).

GitHub Packages is the second channel. Consumers that still use it add this `.npmrc`:

```
@shiftsec:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

```bash
pnpm add @shiftsec/dashkit@^0.1.0
```

Locally, that `GITHUB_TOKEN` is a classic personal access token with `read:packages`. In GitHub Actions it is the workflow token with `packages: read`. A consumer repository's `GITHUB_TOKEN` can read a private package only after the grant in the checklist below. Tailwind scans `node_modules/@shiftsec/dashkit/dist/client`.

## Upgrading

Stay on `0.x` until a `1.0` release says the API is stable. Until then a **minor** bump may change or remove exports, schema fields, or import paths. A patch bump should not.

Read `CHANGELOG.md` on the tag (on `master` that file is `packages/dashkit/CHANGELOG.md`), then bump the pin:

```bash
pnpm add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.2.0
```

`0.1.0` is the first publish. There is no previous package name to alias: imports are `@shiftsec/dashkit` and `@shiftsec/dashkit/*`.

## Manual checklist

An admin does this in GitHub. This pull request cannot do it. The backfill in the section above waits until items 1–3 exist.

1. **Tag ruleset** on `v*`: block updates and deletes.
2. **Branch ruleset** on `release`: block force-push and deletion. Only the Actions bot (`GITHUB_TOKEN`) may push.
3. **Read-only deploy key** on `ShiftSec/dashkit`. Store the private half as a secret in `ShiftSec/shift-platform` for CI and for the Docker/Helm build. The snippets are in [Getting started](getting-started.md#ci-and-docker-installs).

Recorded package visibility: **private**.

GitHub only offers **internal** package visibility when the organization belongs to an enterprise. The org plan is not visible from this repo (`gh api orgs/ShiftSec` returns `plan: null`), so this setup does not assume internal is available. Private, plus the Actions grant below, is the setting to apply. If the package's visibility control also offers Internal, switch it to Internal and update this paragraph to say that is what was used.

4. Open the `@shiftsec/dashkit` package → **Package settings**.
5. Set visibility to **private** (or **internal** if that control is offered and the org plan includes it). Do not set public.
6. Under **Manage Actions access**, add the `shift-platform` repository with the **Read** role. That lets `ShiftSec/shift-platform` Actions install the package from GitHub Packages with `GITHUB_TOKEN` (`packages: read`). It does not grant read access to this repo's contents, which is why the git install uses the deploy key instead. The publishing repo already has access because it published the package.
