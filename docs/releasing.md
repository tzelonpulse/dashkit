# Releasing

`@tzelonpulse/dashkit` ships on one channel: git.

After a version lands on `master`, the Release workflow pushes the built package to the root of the `release/dist` branch and creates an annotated tag `vX.Y.Z`. Consumers pin that tag. The repo is public, so the install needs no registry and no token.

The package stays on `0.x` until the API is stable: a minor bump may break. There is no `1.0` freeze in this setup.

Publishing uses [Changesets](https://github.com/changesets/changesets) and `.github/workflows/release.yml`. The workflow's only token is `GITHUB_TOKEN`. It does not store a PAT.

Permissions sit on the jobs, not on the workflow:

- `release` (the version PR): `contents: write`, `pull-requests: write`.
- `release-branch` (the git tag and the `release/dist` branch): `contents: write` only.

Nothing else. The workflow does not publish to a registry.

Install, the pin, the upgrade, and the Backoffice migration note are in [Getting started](getting-started.md#1-install).

## Cut a change

From the repo root, for a user-facing package change:

```bash
pnpm changeset
```

Commit the file under `.changeset/` with the PR. The pull request template asks for one. A docs-only or internal change says so instead of adding a changeset.

The checked-in version in git stays until the version PR below bumps it.

## What a push to master does

`.github/workflows/release.yml` runs on every push to `master`. Neither job publishes to a registry. `release-branch` still runs when the version-PR job fails. It is skipped only when the run is cancelled.

- If `.changeset/` still has a change, the `release` job opens or updates a pull request titled `chore: version packages`. That PR bumps `packages/dashkit/package.json`, rewrites `packages/dashkit/CHANGELOG.md`, and deletes the consumed changeset files. It does not move `release/dist`. `changesets/action` is invoked with a version script and no publish script, so it never sets `published` and never runs `changeset publish`.
- The `release-branch` job runs on that same push. `scripts/build-release-tree.mjs --check-only` decides, in this order:
  - `git ls-tree --name-only <sha> .changeset/` lists any `.md` file other than `README.md`. The check logs `pending changesets`, writes `skip=true`, and exits 0. Nothing is packed or pushed. This is why the merge of a PR that still has changesets does not cut a tag. `config.json` and `README.md` do not count. This is not a version check.
  - No pending changesets, and `v<version>` already exists. The check writes `skip=true` and exits 0, including when that tag was cut from a different commit (`tag vX.Y.Z already released from <recorded>; nothing to release`). A later push of the same version stays green. The tag does not move.
  - No pending changesets, and the tag is absent. The check writes `skip=false`. The build packs the tree. The push creates `release/dist` and the annotated tag `vX.Y.Z` in one `git push --atomic`.

`pnpm pack` runs `prepack`. Installing the git tag does not: the release manifest has no `scripts`. `src/` is not in the tree. `CHANGELOG.md` is in the tree.

The version PR is what moves `0.1.0` to `0.2.0`. The push of that merge is the first push with no pending changesets, so that is the push that cuts `v0.2.0`. Do not bump the version by hand, and do not create `release/dist` or `vX.Y.Z` outside this workflow.

## The release branch

`scripts/build-release-tree.mjs` builds the tree. The release job and the git-install smoke both call it.

The tree is the `pnpm pack` tarball extracted at the repo root, then the manifest is rewritten:

- `name` stays `@tzelonpulse/dashkit`. `version`, `exports`, `dependencies`, and `peerDependencies` stay. `license` stays `Apache-2.0`. `LICENSE`, `CHANGELOG.md`, and `NOTICE` are in the tree.
- `scripts` and `devDependencies` are deleted. Yarn Berry runs `prepack` on a git dependency, and the source manifest's `prepack` is `pnpm run build`.
- `repository.directory` is deleted. The `source` condition is removed from `imports["#shared/*"]`, because `src/` is not shipped.
- There is no `workspace:` dependency. `pnpm pack` has already rewritten those.
- There is no `.github/` and no `src/`. A workflow file on `release/dist` would run on every push to that branch.

The first commit on `release/dist` is an orphan, so none of `master` is in its history. Every later release is a normal commit whose parent is the previous release. The commit message is `release: v<version> (from <master sha>)`. The push is a fast-forward of `release/dist` and the new tag together (`git push --atomic`). The script never force-pushes, so the branch can be protected. The branch is `release/dist`.

## Tags

The install tag is the annotated tag `v<version>` on that release commit. `package.json` `"version"` on the tagged commit is `<version>` (the tag without the `v`).

Tags are created once and never moved.

The release job is three steps. The check step has the token and runs `git ls-tree` for pending changesets, `git ls-remote`, and the ancestor check. The build step has no token and runs `pnpm pack`. The push step has the token and pushes with `--from-dir`. It does not pack.

Before `pnpm pack`, the check looks for pending `.changeset/*.md` files (anything other than `README.md`). If any exist it writes `skip=true` and stops. Otherwise it reads `version` from `packages/dashkit/package.json` at the source SHA and runs `git ls-remote` for `refs/tags/v<version>` and `refs/heads/release/dist`.

- Pending changesets on the source commit (`git ls-tree --name-only <sha> .changeset/`, any `.md` other than `README.md`). The check writes `skip=true`. Nothing is built or pushed.
- The tag is absent. The check writes `skip=false`. The build packs the tree. The push compares that git tree to the remote tag, then pushes `release/dist` and `v<version>` together.
- The tag exists, including when its commit message records a different source SHA. `--check-only` logs `already released from <recorded>; nothing to release`, writes `skip=true`, and exits 0. The tag does not move.
- The tag exists, but its commit message is not `release: v<version> (from <sha>)`. `--check-only` logs `tag vX.Y.Z exists (not cut by this workflow); nothing to release`, writes `skip=true`, and exits 0. The push path still refuses a different tree.
- The tag commit message records this source SHA (`release: v<version> (from <sha>)`), and `release/dist` contains that commit (`git merge-base --is-ancestor`). The check logs a no-op, writes `skip=true`, and exits 0. The build and the push do not run.
- The tag commit message records this source SHA, but `release/dist` is missing or does not contain that commit. The check fails. The message names the tag's commit. The repair is to create or fast-forward `release/dist` to that commit. Nothing is built or pushed.
- The push path, not `--check-only`, still refuses a different source. The message is `tag vX.Y.Z was released from <recorded>, not <sha>; a version is released from one source. Refusing.` Nothing is pushed.
- After a build, the push compares the built git tree to the tag. A different tree fails and pushes nothing. That comparison is the final gate.

## After a failed run

Do not re-run the job on an existing tag until you know which of these happened.

- The push was rejected and neither `release/dist` nor the tag is on the remote. Fix the cause (credentials or the ruleset) and run the job again. An atomic push leaves both refs unmoved.
- The tag exists and `release/dist` does not contain the tag's commit. Do not run the job again. Create or fast-forward `release/dist` to the commit named in the error. That push is manual.
- `--check-only` saw a tag that was released from a different source SHA. That is a no-op (`skip=true`). The tag does not move. The push path, if it is invoked anyway, refuses and names both SHAs (`was released from <recorded>, not <sha>`). Do not move the tag. A version is released from one source. Publish a new version.
- The built tree does not match the tag. Do not run the job again and do not move the tag. Publish a new version.

pnpm and npm lockfiles record the resolved commit. Moving a tag would break every consumer lockfile. A tag ruleset on `v*` (no updates, no deletes) is the matching admin control. See the checklist below.

Install from `vX.Y.Z`. That tag is the release commit, not a commit on `master`.

## Building an older master commit

`workflow_dispatch` checks out a commit that is already on `master` and runs the same release-branch steps. The workflow only accepts `workflow_dispatch` from `master`. `ref` must be a hex commit SHA that is already an ancestor of `origin/master`. The job resolves it to the full 40-character SHA before checkout. A branch name, a tag name, or a commit that is not on `master` fails the job, so unreviewed code cannot become a `v*` tag. If the tag for that commit's package version already exists, the run is a no-op (`skip=true`) and the tag does not move.

## The version PR does not start CI by itself

GitHub does not run workflows for events that `GITHUB_TOKEN` creates. The version PR is opened by that token, so the required checks stay pending and the PR cannot merge.

On a personal account, **Allow GitHub Actions to create and approve pull requests** is off until an admin turns it on. Until that setting is on, the version PR cannot open. This repository change does not flip that setting.

Once the PR exists, close it and reopen it. That is a human event, and the test workflow runs. Do not add a PAT to work around this.

A tag this workflow pushes with `GITHUB_TOKEN` also does not start other workflows.

## Use from another repo

The dependency, in every consuming app:

```bash
pnpm add git+https://github.com/tzelonpulse/dashkit.git#v0.2.0
```

```json
"@tzelonpulse/dashkit": "git+https://github.com/tzelonpulse/dashkit.git#v0.2.0"
```

Pin `#vX.Y.Z`. Never `#release/dist`. The full wiring order is in [Getting started](getting-started.md). Tailwind scans `node_modules/@tzelonpulse/dashkit/dist/client`.

## Upgrading

Stay on `0.x` until a `1.0` release says the API is stable. Until then a **minor** bump may change or remove exports, schema fields, or import paths. A patch bump should not.

Read `CHANGELOG.md` on the tag (on `master` that file is `packages/dashkit/CHANGELOG.md`), then bump the pin:

```bash
pnpm add git+https://github.com/tzelonpulse/dashkit.git#v0.3.0
```

Imports are `@tzelonpulse/dashkit` and `@tzelonpulse/dashkit/*`. The previous name has no alias.

## Manual checklist

An admin does this in GitHub. This pull request cannot do it.

1. **Allow GitHub Actions to create and approve pull requests**, or the version PR never opens.
2. **Tag ruleset** on `v*`: block updates and deletes.
3. **Branch ruleset** on `release/dist`: block force-push and deletion. Only the Actions bot (`GITHUB_TOKEN`) may push.
