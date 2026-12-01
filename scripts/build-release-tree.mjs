import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

// Org branch rules allow `master` or `name/name` only. release.yml and the smoke
// test import this; do not repeat the string.
export const RELEASE_BRANCH = 'release/dist'

function nextValue(argv, index, key) {
  const value = argv[index + 1]
  if (!value) throw new Error(`missing value for --${key}`)
  if (value.startsWith('--')) throw new Error(`missing value for --${key}`)
  return value
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i]
    if (!item.startsWith('--')) throw new Error(`unexpected argument ${item}`)
    const key = item.slice(2)
    if (key === 'check-only') {
      args[key] = true
      continue
    }
    args[key] = nextValue(argv, i, key)
    i += 1
  }
  return args
}

function git(cwd, args, env) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
  })
  if (result.error) throw result.error
  return result
}

function text(value) {
  if (value) return value
  return ''
}

function gitOk(cwd, args) {
  const result = git(cwd, args)
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed\n${text(result.stdout)}\n${text(result.stderr)}`)
  }
  return text(result.stdout).trim()
}

function commandEnv() {
  const env = { ...process.env }
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  delete env.NODE_AUTH_TOKEN
  return env
}

function releaseRef() {
  return `refs/heads/${RELEASE_BRANCH}`
}

function conditionMap(value) {
  if (!value || typeof value !== 'object') return null
  if (Array.isArray(value)) return null
  return value
}

function collapseSharedDefault(shared) {
  delete shared.source
  if (Object.keys(shared).length !== 1) return shared
  if (typeof shared.default !== 'string') return shared
  return shared.default
}

function dropRepositoryDirectory(pkg) {
  if (!pkg.repository) return
  if (typeof pkg.repository !== 'object') return
  delete pkg.repository.directory
}

function rewriteManifest(pkg) {
  delete pkg.scripts
  delete pkg.devDependencies
  dropRepositoryDirectory(pkg)
  const imports = pkg.imports
  const shared = imports ? conditionMap(imports['#shared/*']) : null
  if (!shared) return
  imports['#shared/*'] = collapseSharedDefault(shared)
}

function assertReleaseName(pkg) {
  if (pkg.name !== '@tzelonpulse/dashkit') throw new Error(`release name is ${pkg.name}`)
}

function assertVersionShape(version) {
  if (typeof version !== 'string') throw new Error('release package.json has no version')
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`unsupported release version ${version}`)
  }
}

function assertScriptsRemoved(pkg) {
  if (pkg.scripts !== undefined) throw new Error('release package.json still has scripts')
  if (pkg.devDependencies !== undefined) throw new Error('release package.json still has devDependencies')
}

function assertRepository(pkg) {
  if (pkg.repository?.directory !== undefined) {
    throw new Error('release package.json still has repository.directory')
  }
}

function assertDependencyFields(pkg) {
  if (!pkg.exports) throw new Error('release package.json is missing exports')
  if (!pkg.dependencies) throw new Error('release package.json is missing dependencies')
  if (!pkg.peerDependencies) throw new Error('release package.json is missing peerDependencies')
}

function sharedImportText(pkg) {
  const shared = pkg.imports?.['#shared/*']
  if (typeof shared === 'string') return shared
  return JSON.stringify(shared ?? '')
}

function assertSharedTarget(pkg) {
  const sharedText = sharedImportText(pkg)
  if (!sharedText.includes('dist/shared')) throw new Error(`#shared/* does not point at dist (${sharedText})`)
  if (sharedText.includes('/src/')) throw new Error('#shared/* still points at src')
}

function assertNoSourceCondition(pkg) {
  const shared = conditionMap(pkg.imports?.['#shared/*'])
  if (!shared) return
  if ('source' in shared) throw new Error('#shared/* still has a source condition')
}

function assertNoWorkspace(pkg) {
  if (JSON.stringify(pkg).includes('workspace:')) {
    throw new Error('release package.json has a workspace: dependency')
  }
}

function assertManifest(pkg) {
  assertReleaseName(pkg)
  assertVersionShape(pkg.version)
  assertScriptsRemoved(pkg)
  assertRepository(pkg)
  assertDependencyFields(pkg)
  assertSharedTarget(pkg)
  assertNoSourceCondition(pkg)
  assertNoWorkspace(pkg)
  return `v${pkg.version}`
}

function assertTreeLayout(dir) {
  for (const name of ['.github', 'src']) {
    if (existsSync(join(dir, name))) throw new Error(`release tree contains ${name}/`)
  }
}

function runPublint(buildRepo, dir) {
  const publint = join(buildRepo, 'packages/dashkit/node_modules/.bin/publint')
  if (!existsSync(publint)) throw new Error('publint is not installed; run pnpm install in the build repo')
  execFileSync(publint, ['run', dir, '--strict', '--pack', 'false'], {
    stdio: 'inherit',
    env: commandEnv(),
  })
  console.log('publint --strict ok')
}

function writeManifest(dir, pkg) {
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`)
}

function preparePackedTree(buildRepo) {
  const scratch = mkdtempSync(join(tmpdir(), 'dashkit-release-pack-'))
  try {
    execFileSync(
      'pnpm',
      ['--filter', '@tzelonpulse/dashkit', 'pack', '--pack-destination', scratch],
      { cwd: buildRepo, stdio: 'inherit', env: commandEnv() }
    )
    const tarball = readdirSync(scratch).find((name) => name.endsWith('.tgz'))
    if (!tarball) throw new Error('pnpm pack did not write a tarball')
    const extracted = mkdtempSync(join(tmpdir(), 'dashkit-release-tree-'))
    execFileSync('tar', ['-xzf', join(scratch, tarball), '-C', extracted])
    return finishTree(buildRepo, join(extracted, 'package'), true)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

function finishTree(buildRepo, dir, publint) {
  const pkgPath = join(dir, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  rewriteManifest(pkg)
  const tag = assertManifest(pkg)
  writeManifest(dir, pkg)
  assertTreeLayout(dir)
  if (publint) runPublint(buildRepo, dir)
  return { dir, tag, version: pkg.version }
}

function copyTree(from, to) {
  for (const name of readdirSync(from)) {
    if (name === '.git') continue
    cpSync(join(from, name), join(to, name), { recursive: true })
  }
}

function gitTreeHash(dir) {
  const repo = mkdtempSync(join(tmpdir(), 'dashkit-tree-hash-'))
  try {
    gitOk(repo, ['init', '-q'])
    gitOk(repo, ['config', 'core.autocrlf', 'false'])
    copyTree(dir, repo)
    gitOk(repo, ['add', '-A'])
    return gitOk(repo, ['write-tree'])
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

function scpHost(url) {
  const match = /^[^@]+@([^:/]+):/.exec(url)
  if (!match) return ''
  return match[1].toLowerCase()
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return scpHost(url)
  }
}

function isGitHubHost(host) {
  if (host === 'github.com') return true
  return host.endsWith('.github.com')
}

function isGitHubRemote(url) {
  return isGitHubHost(hostnameOf(url))
}

function assertPushAllowed(url) {
  if (isGitHubRemote(url) && process.env.DASHKIT_RELEASE_PUSH !== '1') {
    throw new Error('refusing to push to GitHub; set DASHKIT_RELEASE_PUSH=1 in the release workflow')
  }
}

function originUrl(repo) {
  return gitOk(repo, ['remote', 'get-url', 'origin'])
}

function applyGitHubToken(work) {
  const token = process.env.GH_TOKEN
  if (!token) throw new Error('GH_TOKEN is required to push to GitHub')
  const basic = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64')
  const result = git(work, [
    'config',
    'http.https://github.com/.extraheader',
    `AUTHORIZATION: basic ${basic}`,
  ])
  if (result.status !== 0) throw new Error('could not set the GitHub push credential')
}

function remoteHas(url, ref, cwd) {
  const result = git(cwd, ['ls-remote', url, ref])
  if (result.status !== 0) {
    throw new Error(`git ls-remote ${ref} failed\n${result.stderr ?? ''}`)
  }
  return (result.stdout ?? '').trim().length > 0
}

function configureWork(work) {
  gitOk(work, ['init', '-q', '-b', RELEASE_BRANCH])
  gitOk(work, ['config', 'user.name', 'github-actions[bot]'])
  gitOk(work, ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'])
  gitOk(work, ['config', 'core.autocrlf', 'false'])
}

function commitTree(work, treeDir, message) {
  const head = git(work, ['rev-parse', '--verify', 'HEAD'])
  if (head.status === 0) gitOk(work, ['rm', '-rf', '-q', '.'])
  copyTree(treeDir, work)
  gitOk(work, ['add', '-A'])
  const dirty = gitOk(work, ['status', '--porcelain'])
  if (dirty.length > 0) gitOk(work, ['commit', '-m', message])
}

function assertSourceSha(sourceSha) {
  if (!/^[0-9a-f]{7,40}$/.test(sourceSha)) throw new Error(`source sha must be a hex commit, got ${sourceSha}`)
}

function differentTreeMessage(tag) {
  return `tag ${tag} already exists and points at a different tree`
}

function differentSourceMessage(tag, recorded, sourceSha) {
  return `tag ${tag} was released from ${recorded}, not ${sourceSha}; a version is released from one source. Refusing.`
}

function repairMessage(tag, commit) {
  return `tag ${tag} already points at this tree, but ${releaseRef()} does not contain ${commit}. Create or fast-forward ${RELEASE_BRANCH} to ${commit}. Refusing to push.`
}

function configureRemote(work, url) {
  gitOk(work, ['init', '-q'])
  gitOk(work, ['remote', 'add', 'origin', url])
  if (isGitHubRemote(url)) applyGitHubToken(work)
}

function fetchTagCommit(work, url, tag) {
  const tagRef = `refs/tags/${tag}`
  if (!remoteHas(url, tagRef, work)) return null
  gitOk(work, ['fetch', 'origin', `${tagRef}:${tagRef}`])
  return gitOk(work, ['rev-parse', `${tag}^{commit}`])
}

function fetchReleaseTip(work, url) {
  const ref = releaseRef()
  if (!remoteHas(url, ref, work)) return null
  const remoteRef = `refs/remotes/origin/${RELEASE_BRANCH}`
  gitOk(work, ['fetch', 'origin', `${ref}:${remoteRef}`])
  return gitOk(work, ['rev-parse', remoteRef])
}

function assertBranchContains(work, url, tagCommit, tag) {
  const tip = fetchReleaseTip(work, url)
  if (!tip) throw new Error(repairMessage(tag, tagCommit))
  const ancestor = git(work, ['merge-base', '--is-ancestor', tagCommit, tip])
  if (ancestor.error) throw ancestor.error
  if (ancestor.status !== 0) throw new Error(repairMessage(tag, tagCommit))
}

function readSourceVersion(repo, sourceSha) {
  assertSourceSha(sourceSha)
  const raw = gitOk(repo, ['show', `${sourceSha}:packages/dashkit/package.json`])
  let pkg
  try {
    pkg = JSON.parse(raw)
  } catch {
    throw new Error(`packages/dashkit/package.json at ${sourceSha} is not JSON`)
  }
  assertVersionShape(pkg.version)
  return pkg.version
}

function recordedSource(message) {
  const match = /^release: \S+ \(from ([0-9a-f]{7,40})\)$/.exec(message)
  if (!match) return ''
  return match[1]
}

function sameSource(buildRepo, recorded, sourceSha) {
  const source = gitOk(buildRepo, ['rev-parse', '--verify', `${sourceSha}^{commit}`])
  if (recorded === source) return true
  const resolved = git(buildRepo, ['rev-parse', '--verify', `${recorded}^{commit}`])
  if (resolved.status !== 0) return false
  return text(resolved.stdout).trim() === source
}

function taggedTree(work, url, tag) {
  const commit = fetchTagCommit(work, url, tag)
  if (!commit) return null
  return { commit, tree: gitOk(work, ['rev-parse', `${tag}^{tree}`]) }
}

function checkoutRelease(work, url) {
  const tip = fetchReleaseTip(work, url)
  if (!tip) return
  gitOk(work, ['checkout', '-B', RELEASE_BRANCH, `refs/remotes/origin/${RELEASE_BRANCH}`])
}

// A matching recorded source SHA can skip the build. On --check-only, a tag that
// already exists is also a skip, even when it was cut from another commit or its
// subject is not `release: vX.Y.Z (from <sha>)`, so a later push of the same
// version stays green. The push path still refuses a different source, and a
// different tree. The built git tree is compared later, before any push.
function stopForExistingTag(args, buildRepo, checkOnly) {
  if (!args.remote) return false
  const sourceSha = args['source-sha']
  const tag = `v${readSourceVersion(buildRepo, sourceSha)}`
  const url = remoteUrl(args.remote)
  const work = mkdtempSync(join(tmpdir(), 'dashkit-release-check-'))
  try {
    configureRemote(work, url)
    const tagCommit = fetchTagCommit(work, url, tag)
    if (!tagCommit) return false
    if (args['from-dir']) return false
    const recorded = recordedSource(gitOk(work, ['log', '-1', '--format=%s', tagCommit]))
    if (!recorded) {
      if (checkOnly) {
        console.log(`tag ${tag} exists (not cut by this workflow); nothing to release`)
        return true
      }
      return false
    }
    if (!sameSource(buildRepo, recorded, sourceSha)) {
      if (checkOnly) {
        console.log(`tag ${tag} already released from ${recorded}; nothing to release`)
        return true
      }
      throw new Error(differentSourceMessage(tag, recorded, sourceSha))
    }
    assertBranchContains(work, url, tagCommit, tag)
    console.log(`tag ${tag} already points at this tree; nothing to do`)
    return true
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

function writeSkip(stop) {
  const path = process.env.GITHUB_OUTPUT
  if (!path) return
  appendFileSync(path, `skip=${stop ? 'true' : 'false'}\n`)
}

// A pending changeset is any `.changeset/*.md` in the source commit other than
// README.md. config.json does not count. This is not a version check.
function pendingChangesetNames(repoDir, sourceSha) {
  assertSourceSha(sourceSha)
  const result = git(repoDir, ['ls-tree', '--name-only', sourceSha, '.changeset/'])
  if (result.status !== 0) {
    throw new Error(`git ls-tree .changeset/ failed\n${text(result.stderr)}`)
  }
  return text(result.stdout)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(line.lastIndexOf('/') + 1))
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
}

function releaseBlockedByChangesets(repoDir, sourceSha) {
  const pending = pendingChangesetNames(repoDir, sourceSha)
  if (pending.length === 0) return false
  console.log(`pending changesets (${pending.join(', ')}); not releasing`)
  return true
}

function runCheckOnly(args, buildRepo) {
  if (!args.remote) throw new Error('--check-only requires --remote')
  if (releaseBlockedByChangesets(buildRepo, args['source-sha'])) {
    writeSkip(true)
    return
  }
  writeSkip(stopForExistingTag(args, buildRepo, true))
}

function publishPrepared(work, treeDir, tag, expectedTree, sourceSha) {
  const message = `release: ${tag} (from ${sourceSha})`
  commitTree(work, treeDir, message)
  const committed = gitOk(work, ['rev-parse', 'HEAD^{tree}'])
  if (committed !== expectedTree) throw new Error('committed release tree does not match the built tree')
  const tagRef = `refs/tags/${tag}`
  gitOk(work, ['tag', '-a', tag, '-m', tag])
  const ref = releaseRef()
  gitOk(work, ['push', '--atomic', 'origin', `${ref}:${ref}`, `${tagRef}:${tagRef}`])
  console.log(`${message} pushed ${RELEASE_BRANCH} and ${tag}`)
}

function publishTree(tree, remote, sourceSha, buildRepo) {
  assertSourceSha(sourceSha)
  const url = remote === 'origin' ? originUrl(scriptRoot) : remote
  assertPushAllowed(url)
  const expectedTree = gitTreeHash(tree.dir)
  const work = mkdtempSync(join(tmpdir(), 'dashkit-release-git-'))
  try {
    configureWork(work)
    gitOk(work, ['remote', 'add', 'origin', url])
    if (isGitHubRemote(url)) applyGitHubToken(work)
    const tagged = taggedTree(work, url, tree.tag)
    if (tagged) {
      const recorded = recordedSource(gitOk(work, ['log', '-1', '--format=%s', tagged.commit]))
      if (recorded && !sameSource(buildRepo, recorded, sourceSha)) {
        throw new Error(differentSourceMessage(tree.tag, recorded, sourceSha))
      }
    }
    if (tagged && tagged.tree !== expectedTree) throw new Error(differentTreeMessage(tree.tag))
    if (tagged && tagged.tree === expectedTree) {
      assertBranchContains(work, url, tagged.commit, tree.tag)
      console.log(`tag ${tree.tag} already points at this tree; nothing to do`)
      return { noop: true, tag: tree.tag }
    }
    checkoutRelease(work, url)
    publishPrepared(work, tree.dir, tree.tag, expectedTree, sourceSha)
    return { noop: false, tag: tree.tag }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

function copyPrepared(from, to) {
  rmSync(to, { recursive: true, force: true })
  mkdirSync(to, { recursive: true })
  copyTree(from, to)
}

function remoteUrl(remote) {
  if (remote === 'origin') return originUrl(scriptRoot)
  return remote
}

function requireOutput(args) {
  if (args.out) return
  if (args.remote) return
  throw new Error('pass --out <dir>, --remote <origin|url>, or both')
}

function requireRemote(args) {
  requireOutput(args)
  if (!args.remote) return
  if (!args['source-sha']) throw new Error('--remote requires --source-sha')
  assertPushAllowed(remoteUrl(args.remote))
}

function emitTree(args, tree, buildRepo) {
  if (args.out) copyPrepared(tree.dir, resolve(args.out))
  if (args.remote) publishTree(tree, args.remote, args['source-sha'], buildRepo)
  if (!args.remote) console.log(`release tree ${tree.version} (${tree.tag})`)
}

function discardTree(owned, tree) {
  if (owned) rmSync(owned, { recursive: true, force: true })
  if (!owned && tree) rmSync(dirname(tree.dir), { recursive: true, force: true })
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const buildRepo = resolve(args.repo ?? scriptRoot)
  requireRemote(args)
  if (args['check-only']) {
    runCheckOnly(args, buildRepo)
    return
  }
  if (args['source-sha'] && releaseBlockedByChangesets(buildRepo, args['source-sha'])) {
    writeSkip(true)
    return
  }
  if (stopForExistingTag(args, buildRepo, false)) return
  const owned = args['from-dir'] ? prepareCopy(resolve(args['from-dir'])) : null
  let tree = null
  try {
    tree = owned ? finishTree(buildRepo, owned, false) : preparePackedTree(buildRepo)
    emitTree(args, tree, buildRepo)
  } finally {
    discardTree(owned, tree)
  }
}

function prepareCopy(from) {
  const dir = mkdtempSync(join(tmpdir(), 'dashkit-release-from-'))
  copyTree(from, dir)
  return dir
}

function isDirectRun() {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isDirectRun()) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
