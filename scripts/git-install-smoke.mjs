import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeTypeProbe } from './type-probe.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const script = join(root, 'scripts/build-release-tree.mjs')
const refCheck = join(root, 'scripts/check-release-ref.mjs')
const smokeTag = 'v0.0.0-smoke'
const peers = [
  '@adonisjs/core@^7',
  '@adonisjs/lucid@^22',
  '@vinejs/vine@^4',
  '@inertiajs/react@^3.4',
  'react@^19',
  'react-dom@^19',
  'luxon@^3',
  'typescript@~6.0.3',
]
const notes = []

function note(line) {
  notes.push(line)
  console.log(line)
}

function commandOutput(result, inherit) {
  if (inherit) return ''
  return `${result.stdout ?? ''}\n${result.stderr ?? ''}`
}

function expectFailure(status, output) {
  if (status === 0) throw new Error(`expected failure\n${output}`)
  return output
}

function expectSuccess(status, output, args) {
  if (status !== 0) throw new Error(`node ${args[1] ?? args[0]} failed\n${output}`)
  return output
}

function runNode(args, options = {}) {
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : 'pipe',
  })
  const output = commandOutput(result, options.inherit)
  if (options.fail) return expectFailure(result.status, output)
  return expectSuccess(result.status, output, args)
}

function git(repo, args) {
  const result = spawnSync('git', ['--git-dir', repo, ...args], { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed\n${result.stderr}`)
  return result.stdout.trim()
}

function parentsOf(repo, rev) {
  return git(repo, ['rev-list', '--parents', '-n', '1', rev]).split(/\s+/)
}

function readTaggedPackage(repo, tag) {
  return JSON.parse(git(repo, ['show', `${tag}:package.json`]))
}

function assertReleaseName(pkg, where) {
  if (pkg.name !== '@shiftsec/dashkit') throw new Error(`${where} name is ${pkg.name}`)
}

function assertNoInstallMetadata(pkg, where) {
  if (pkg.scripts !== undefined) throw new Error(`${where} still has scripts`)
  if (pkg.devDependencies !== undefined) throw new Error(`${where} still has devDependencies`)
  if (JSON.stringify(pkg).includes('workspace:')) throw new Error(`${where} has a workspace: dependency`)
}

function sharedText(pkg) {
  if (!pkg.imports) return ''
  const shared = pkg.imports['#shared/*']
  if (shared === undefined) return ''
  return JSON.stringify(shared)
}

function assertSharedImport(pkg, where) {
  const shared = sharedText(pkg)
  if (shared.includes('source')) throw new Error(`${where} #shared/* still points at source`)
  if (shared.includes('/src/')) throw new Error(`${where} #shared/* still points at source`)
}

function assertReleaseManifest(pkg, where) {
  assertReleaseName(pkg, where)
  assertNoInstallMetadata(pkg, where)
  assertSharedImport(pkg, where)
}

function hashDir(dir) {
  const files = []
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name)
      if (statSync(full).isDirectory()) walk(full)
      else files.push(full)
    }
  }
  walk(dir)
  const hash = createHash('sha256')
  for (const file of files) {
    hash.update(relative(dir, file))
    hash.update(readFileSync(file))
  }
  return hash.digest('hex')
}

function commandBuffer(result, fallback) {
  if (result.status === 0) return result.stdout
  throw new Error(result.stderr?.toString() ?? fallback)
}

function archivedDist(repo, tag, dest) {
  mkdirSync(dest, { recursive: true })
  const tar = commandBuffer(
    spawnSync('git', ['--git-dir', repo, 'archive', tag], { maxBuffer: 32 * 1024 * 1024 }),
    'git archive failed'
  )
  const extracted = join(dest, 'files')
  mkdirSync(extracted)
  commandBuffer(spawnSync('tar', ['-x', '-C', extracted], { input: tar }), 'tar failed')
  return hashDir(join(extracted, 'dist'))
}

function assertNoLifecycle(log, manager) {
  const hits = log.split('\n').filter((line) => {
    return (
      line.includes('@shiftsec/dashkit') &&
      /\b(preinstall|postinstall|prepare|prepack|postpack|prepublish|prepublishOnly|postpublish)\b/i.test(line)
    )
  })
  if (hits.length > 0) throw new Error(`${manager} ran a dashkit lifecycle script\n${hits.join('\n')}`)
}

function runChecked(command, args, cwd, env) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' })
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed\n${output}`)
  return output
}

function writeConsumerFiles(app) {
  writeFileSync(
    join(app, 'load.mjs'),
    `const server = await import('@shiftsec/dashkit')
const client = await import('@shiftsec/dashkit/client')
const provider = await import('@shiftsec/dashkit/provider')

if (typeof server.defineResource !== 'function') throw new Error('server entry did not load')
if (typeof client.registerDashkit !== 'function') throw new Error('client entry did not load')
if (typeof provider.default !== 'function') throw new Error('provider entry did not load')
console.log('git install entries loaded')
`
  )
  writeTypeProbe(app)
}

function assertInstalledTree(installed, distHash) {
  if (existsSync(join(installed, 'src'))) throw new Error('git install shipped src/')
  if (existsSync(join(installed, '.github'))) throw new Error('git install shipped .github/')
  if (hashDir(join(installed, 'dist')) !== distHash) throw new Error('dist/ changed during install')
}

function assertInstalled(app, distHash) {
  const installed = join(app, 'node_modules', '@shiftsec', 'dashkit')
  const pkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  assertReleaseManifest(pkg, 'installed package')
  assertInstalledTree(installed, distHash)
  writeConsumerFiles(app)
  runChecked(process.execPath, ['load.mjs'], app, process.env)
  const tsc = join(app, 'node_modules', 'typescript', 'bin', 'tsc')
  if (!existsSync(tsc)) throw new Error('typescript was not installed')
  runChecked(process.execPath, [tsc, '--noEmit', '-p', 'tsconfig.json'], app, process.env)
}

function readOptional(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return ''
    throw error
  }
}

function yarnrcPrefix(path) {
  const raw = readOptional(path).trim()
  if (!raw) return ''
  return `${raw}\n`
}

function installWith(manager, spec, app, env, distHash) {
  mkdirSync(app)
  if (manager === 'npm') {
    writeFileSync(join(app, 'package.json'), '{"name":"dashkit-smoke","private":true,"version":"0.0.0"}\n')
    const log = runChecked('npm', ['install', '--ignore-scripts=false', spec, ...peers], app, env)
    assertNoLifecycle(log, 'npm')
  } else if (manager === 'pnpm') {
    writeFileSync(join(app, 'package.json'), '{"name":"dashkit-smoke","private":true,"version":"0.0.0"}\n')
    const log = runChecked('corepack', ['pnpm@10', 'add', spec, ...peers], app, env)
    assertNoLifecycle(log, 'pnpm')
  } else {
    runChecked('corepack', ['yarn@4', 'init', '-2'], app, env)
    const yarnrc = join(app, '.yarnrc.yml')
    const existing = yarnrcPrefix(yarnrc)
    writeFileSync(
      yarnrc,
      `${existing}nodeLinker: node-modules
approvedGitRepositories:
  - "git://127.0.0.1/**"
`
    )
    const log = runChecked('corepack', ['yarn@4', 'add', `@shiftsec/dashkit@${spec}`, ...peers], app, env)
    assertNoLifecycle(log, 'yarn')
  }
  assertInstalled(app, distHash)
  note(`${manager} installed ${spec}`)
  rmSync(app, { recursive: true, force: true })
}

function startGitDaemon(scratch) {
  const daemon = spawn(
    'git',
    [
      'daemon',
      '--reuseaddr',
      '--export-all',
      '--listen=127.0.0.1',
      '--port=9418',
      `--base-path=${scratch}`,
      '--',
      scratch,
    ],
    { stdio: 'ignore' }
  )
  const url = 'git://127.0.0.1/bare.git'
  for (let attempt = 0; attempt < 50; attempt++) {
    const probe = spawnSync('git', ['ls-remote', url], { encoding: 'utf8' })
    if (probe.status === 0 && daemon.exitCode === null) return daemon
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
  }
  daemon.kill('SIGTERM')
  throw new Error('git daemon did not serve the smoke repo')
}

function toolVersion(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed\n${result.stderr}`)
  return (result.stdout || result.stderr).trim()
}

function writeSummary() {
  const body = ['## Git install smoke', '', ...notes.map((line) => `- ${line}`), ''].join('\n')
  console.log(`\n${body}`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${body}\n`, { flag: 'a' })
  }
}

function sourceSha() {
  return spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
}

function runRefCheck(ref, cwd, outputPath) {
  const env = { ...process.env, REF: ref }
  if (outputPath) env.GITHUB_OUTPUT = outputPath
  return spawnSync(process.execPath, [refCheck], {
    cwd,
    env,
    encoding: 'utf8',
  })
}

function assertRefRejected(ref, cwd) {
  const result = runRefCheck(ref, cwd)
  if (result.status === 0) throw new Error(`ref ${ref} was accepted`)
}

function assertTextIncludes(text, needle) {
  if (!text.includes(needle)) throw new Error(`missing ${needle} in ${text}`)
}

function assertMergedShaAccepted(ref, cwd, full) {
  const output = join(cwd, 'github-output')
  const result = runRefCheck(ref, cwd, output)
  if (result.status !== 0) throw new Error(textOf(result))
  assertTextIncludes(result.stdout, full)
  assertTextIncludes(readFileSync(output, 'utf8'), `sha=${full}`)
}

function textOf(result) {
  return `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim()
}

function gitIn(cwd, args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'dashkit-smoke',
      GIT_AUTHOR_EMAIL: 'dashkit-smoke@example.com',
      GIT_COMMITTER_NAME: 'dashkit-smoke',
      GIT_COMMITTER_EMAIL: 'dashkit-smoke@example.com',
    },
  })
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(' ')} failed`)
  return result.stdout.trim()
}

function refFixture(dir) {
  gitIn(dir, ['init', '-q', '-b', 'master'])
  writeFileSync(join(dir, 'keep'), 'on master\n')
  gitIn(dir, ['add', 'keep'])
  gitIn(dir, ['commit', '-m', 'on master'])
  const merged = gitIn(dir, ['rev-parse', 'HEAD'])
  gitIn(dir, ['update-ref', 'refs/remotes/origin/master', merged])
  writeFileSync(join(dir, 'keep'), 'not on master\n')
  gitIn(dir, ['add', 'keep'])
  gitIn(dir, ['commit', '-m', 'not on master'])
  return { merged, unmerged: gitIn(dir, ['rev-parse', 'HEAD']) }
}

function assertDispatchRefGate(dir) {
  const fixture = join(dir, 'ref-gate')
  mkdirSync(fixture)
  const commits = refFixture(fixture)
  assertRefRejected('master', fixture)
  assertRefRejected('597e1a8; echo pwned', fixture)
  assertMergedShaAccepted(commits.merged.slice(0, 7), fixture, commits.merged)
  assertRefRejected(commits.unmerged, fixture)
  note('dispatch ref must be a hex SHA already on origin/master')
}

function refuseGitHubPush(sha) {
  const refused = runNode(
    [script, '--remote', 'https://github.com/ShiftSec/dashkit.git', '--source-sha', sha],
    { fail: true }
  )
  if (!refused.includes('refusing to push')) throw new Error(refused)
  note('GitHub push without DASHKIT_RELEASE_PUSH is refused')
}

function assertVersionMatchesTag(tagged, built, tag) {
  if (tagged.version !== built.version) throw new Error(`tag ${tag} does not match version ${tagged.version}`)
  if (tag.slice(1) !== tagged.version) throw new Error(`tag ${tag} does not match version ${tagged.version}`)
}

function assertCommitMessage(repo, tag, expected) {
  const message = git(repo, ['log', '-1', '--format=%s', tag])
  if (message !== expected) throw new Error(`commit message ${message}`)
  return message
}

function shippedSource(name) {
  if (name === 'src' || name.startsWith('src/')) return true
  if (name.startsWith('.github/')) return true
  return false
}

function assertFirstRelease(repo, treeDir, sha) {
  const built = JSON.parse(readFileSync(join(treeDir, 'package.json'), 'utf8'))
  const tag = `v${built.version}`
  assertReleaseManifest(built, 'release tree')
  const tagged = readTaggedPackage(repo, tag)
  assertReleaseManifest(tagged, 'tagged commit')
  assertVersionMatchesTag(tagged, built, tag)
  if (git(repo, ['cat-file', '-t', tag]) !== 'tag') throw new Error(`${tag} is not an annotated tag`)
  const message = assertCommitMessage(repo, tag, `release: ${tag} (from ${sha})`)
  const first = parentsOf(repo, tag)
  if (first.length !== 1) throw new Error(`first release has parents ${first.join(' ')}`)
  const names = git(repo, ['ls-tree', '-r', '--name-only', tag]).split('\n')
  if (names.some(shippedSource)) throw new Error('release tree contains src/ or .github/')
  note(`tag ${tag} matches version ${tagged.version}; orphan commit; ${message}`)
  return { tag, first, firstOid: git(repo, ['rev-parse', tag]) }
}

function assertSameTree(repo, tag, firstOid, releaseArgs) {
  runNode(releaseArgs, { inherit: true })
  if (git(repo, ['rev-parse', tag]) !== firstOid) throw new Error('same-tree rerun moved the tag')
  note(`tag ${tag} already pointed at this tree; rerun was a no-op`)
}

function assertDifferentTree(repo, scratch, treeDir, sha, tag, firstOid) {
  const mutated = join(scratch, 'mutated')
  cpSync(treeDir, mutated, { recursive: true })
  writeFileSync(join(mutated, 'README.md'), `${readFileSync(join(mutated, 'README.md'), 'utf8')}\nfixture\n`)
  const mismatch = runNode(
    [script, '--repo', root, '--from-dir', mutated, '--remote', repo, '--source-sha', sha],
    { fail: true }
  )
  if (!mismatch.includes('different tree')) throw new Error(mismatch)
  if (git(repo, ['rev-parse', tag]) !== firstOid) throw new Error('different-tree failure moved the tag')
  note(`tag ${tag} pointing at a different tree fails and is left in place`)
}

function bumpPatch(version) {
  const parts = version.split('.').map((part) => Number(part))
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`
}

function assertChildRelease(repo, scratch, treeDir, sha, tag, first, firstOid) {
  const nextDir = join(scratch, 'next')
  cpSync(treeDir, nextDir, { recursive: true })
  const nextPkg = JSON.parse(readFileSync(join(nextDir, 'package.json'), 'utf8'))
  nextPkg.version = bumpPatch(nextPkg.version)
  writeFileSync(join(nextDir, 'package.json'), `${JSON.stringify(nextPkg, null, 2)}\n`)
  runNode([script, '--repo', root, '--from-dir', nextDir, '--remote', repo, '--source-sha', sha], {
    inherit: true,
  })
  const nextTag = `v${nextPkg.version}`
  const nextParents = parentsOf(repo, nextTag)
  if (nextParents.length !== 2) throw new Error(`second release parents ${nextParents.join(' ')}`)
  if (nextParents[1] !== first[0]) throw new Error(`second release parents ${nextParents.join(' ')}`)
  if (git(repo, ['rev-parse', tag]) !== firstOid) throw new Error('second release moved the first tag')
  assertCommitMessage(repo, nextTag, `release: ${nextTag} (from ${sha})`)
  note(`second release ${nextTag} is a child of ${tag}; no force-push`)
}

function pointHeadAtRelease(repo) {
  const head = spawnSync('git', ['--git-dir', repo, 'symbolic-ref', 'HEAD', 'refs/heads/release'])
  if (head.status !== 0) throw new Error(head.stderr?.toString() || 'could not point HEAD at release')
}

function tagSmokeAlias(repo, commit) {
  const alias = spawnSync('git', ['--git-dir', repo, 'tag', '-a', smokeTag, commit, '-m', smokeTag], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'dashkit-smoke',
      GIT_AUTHOR_EMAIL: 'dashkit-smoke@example.com',
      GIT_COMMITTER_NAME: 'dashkit-smoke',
      GIT_COMMITTER_EMAIL: 'dashkit-smoke@example.com',
    },
  })
  if (alias.status !== 0) throw new Error(alias.stderr || 'could not create the smoke tag')
  if (git(repo, ['rev-parse', `${smokeTag}^{commit}`]) !== commit) {
    throw new Error(`${smokeTag} does not point at the release commit`)
  }
}

function installConsumers(scratch, repo) {
  const fileSpec = `git+file://${repo}#${smokeTag}`
  const distHash = archivedDist(repo, smokeTag, join(scratch, 'archive'))
  const env = {
    ...process.env,
    COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
    YARN_ENABLE_IMMUTABLE_INSTALLS: 'false',
  }
  delete env.CI
  note(
    `package managers: npm ${toolVersion('npm', ['--version'])}, pnpm ${toolVersion('corepack', ['pnpm@10', '--version'])}, yarn ${toolVersion('corepack', ['yarn@4', '--version'])}`
  )
  installWith('npm', fileSpec, join(scratch, 'npm'), env, distHash)
  installWith('pnpm', fileSpec, join(scratch, 'pnpm'), env, distHash)
  // Yarn 4 rejects git+file. git daemon serves this same bare repo and tag.
  const daemon = startGitDaemon(scratch)
  try {
    installWith('yarn', `git://127.0.0.1/bare.git#${smokeTag}`, join(scratch, 'yarn'), env, distHash)
  } finally {
    daemon.kill('SIGTERM')
  }
}

function runSmoke(scratch) {
  const bare = join(scratch, 'bare.git')
  const tree = join(scratch, 'tree')
  const sha = sourceSha()
  const releaseArgs = [script, '--repo', root, '--remote', bare, '--source-sha', sha]
  assertDispatchRefGate(scratch)
  refuseGitHubPush(sha)
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  runNode([...releaseArgs, '--out', tree], { inherit: true })
  const published = assertFirstRelease(bare, tree, sha)
  assertSameTree(bare, published.tag, published.firstOid, releaseArgs)
  assertDifferentTree(bare, scratch, tree, sha, published.tag, published.firstOid)
  assertChildRelease(bare, scratch, tree, sha, published.tag, published.first, published.firstOid)
  tagSmokeAlias(bare, published.first[0])
  // A bare repo's HEAD starts on an unborn master. npm reads refs.HEAD.sha and crashes when it does not resolve.
  pointHeadAtRelease(bare)
  installConsumers(scratch, bare)
  note('imports @shiftsec/dashkit, /client, and /provider; types augmentation typechecks')
  note('no lifecycle script ran and dist/ was not regenerated')
  note('publint --strict passed inside scripts/build-release-tree.mjs')
  writeSummary()
}

function main() {
  const scratch = mkdtempSync(join(tmpdir(), 'dashkit-git-smoke-'))
  try {
    runSmoke(scratch)
    rmSync(scratch, { recursive: true, force: true })
  } catch (error) {
    console.error(`smoke scratch left at ${scratch}`)
    throw error
  }
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : error)
  process.exit(1)
}
