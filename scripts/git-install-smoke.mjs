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
import { RELEASE_BRANCH } from './build-release-tree.mjs'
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
  'typescript@~7.0.2',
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
  const spawnOptions = {
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : 'pipe',
  }
  if (options.env) spawnOptions.env = options.env
  const result = spawnSync(process.execPath, args, spawnOptions)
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
  if (pkg.name !== '@tzelonpulse/dashkit') throw new Error(`${where} name is ${pkg.name}`)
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

function assertApacheLicense(pkg, where) {
  if (pkg.license !== 'Apache-2.0') throw new Error(`${where} license is ${pkg.license}`)
  if (pkg.publishConfig !== undefined) throw new Error(`${where} still has publishConfig`)
}

function assertLicenseFile(dir, where) {
  const path = join(dir, 'LICENSE')
  if (!existsSync(path)) throw new Error(`${where} is missing LICENSE`)
  const text = readFileSync(path, 'utf8')
  if (!text.includes('Apache License')) throw new Error(`${where} LICENSE is not Apache-2.0`)
  if (!text.includes('Copyright 2026 Tzelon Machluf')) throw new Error(`${where} LICENSE copyright`)
}

function assertReleaseManifest(pkg, where) {
  assertReleaseName(pkg, where)
  assertNoInstallMetadata(pkg, where)
  assertSharedImport(pkg, where)
  assertApacheLicense(pkg, where)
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
      line.includes('@tzelonpulse/dashkit') &&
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
    `const server = await import('@tzelonpulse/dashkit')
const client = await import('@tzelonpulse/dashkit/client')
const ui = await import('@tzelonpulse/dashkit/client/ui')
const testing = await import('@tzelonpulse/dashkit/testing')
const provider = await import('@tzelonpulse/dashkit/provider')
const services = import.meta.resolve('@tzelonpulse/dashkit/services/main')
await import('@tzelonpulse/dashkit/types')
const commands = await import('@tzelonpulse/dashkit/commands')
const { readFileSync } = await import('node:fs')
const themeUrl = import.meta.resolve('@tzelonpulse/dashkit/theme.css')
const themeCss = readFileSync(new URL(themeUrl), 'utf8')

if (typeof server.defineResource !== 'function') throw new Error('server entry did not load')
if (typeof client.registerDashkit !== 'function') throw new Error('client entry did not load')
if (typeof client.dashkitPages !== 'object') throw new Error('client pages did not load')
if (typeof ui.Badge !== 'function') throw new Error('client/ui entry did not load')
if (typeof testing.assertActionFlash !== 'function') throw new Error('testing entry did not load')
if (typeof provider.default !== 'function') throw new Error('provider entry did not load')
if (!services.includes('services/main')) throw new Error('services/main did not resolve: ' + services)
const meta = await commands.getMetaData()
if (!meta.some((command) => command.commandName === 'make:dashkit:resource')) {
  throw new Error('commands metadata missing make:dashkit:resource')
}
if (!themeCss.includes('@layer base') || !themeCss.includes('--sidebar-foreground')) {
  throw new Error('theme.css is missing @layer base or --sidebar-foreground')
}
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
  const installed = join(app, 'node_modules', '@tzelonpulse', 'dashkit')
  const pkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  assertReleaseManifest(pkg, 'installed package')
  assertLicenseFile(installed, 'installed package')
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
    const log = runChecked('corepack', ['yarn@4', 'add', `@tzelonpulse/dashkit@${spec}`, ...peers], app, env)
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
    [script, '--remote', 'https://github.com/tzelonpulse/dashkit.git', '--source-sha', sha],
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
  assertLicenseFile(treeDir, 'release tree')
  const tagged = readTaggedPackage(repo, tag)
  assertReleaseManifest(tagged, 'tagged commit')
  assertVersionMatchesTag(tagged, built, tag)
  if (git(repo, ['cat-file', '-t', tag]) !== 'tag') throw new Error(`${tag} is not an annotated tag`)
  const message = assertCommitMessage(repo, tag, `release: ${tag} (from ${sha})`)
  const first = parentsOf(repo, tag)
  if (first.length !== 1) throw new Error(`first release has parents ${first.join(' ')}`)
  const names = git(repo, ['ls-tree', '-r', '--name-only', tag]).split('\n')
  if (names.some(shippedSource)) throw new Error('release tree contains src/ or .github/')
  if (!names.includes('CHANGELOG.md')) throw new Error('release tree is missing CHANGELOG.md')
  if (!names.includes('NOTICE')) throw new Error('release tree is missing NOTICE')
  note(`tag ${tag} matches version ${tagged.version}; orphan commit; ${message}`)
  return { tag, first, firstOid: git(repo, ['rev-parse', tag]) }
}

function assertSameTree(repo, tag, firstOid, releaseArgs) {
  const branch = `refs/heads/${RELEASE_BRANCH}`
  const before = git(repo, ['rev-parse', branch])
  const output = runNode(releaseArgs)
  if (!output.includes('nothing to do')) throw new Error(output)
  if (output.includes('publint')) throw new Error(output)
  if (git(repo, ['rev-parse', tag]) !== firstOid) throw new Error('same-tree rerun moved the tag')
  if (git(repo, ['rev-parse', branch]) !== before) throw new Error('same-tree rerun moved the release branch')
  note(`tag ${tag} already pointed at this tree; rerun was a no-op`)
}

function assertDifferentTree(repo, scratch, treeDir, sha, tag, firstOid) {
  const branch = `refs/heads/${RELEASE_BRANCH}`
  const before = git(repo, ['rev-parse', branch])
  const mutated = join(scratch, 'mutated')
  cpSync(treeDir, mutated, { recursive: true })
  writeFileSync(join(mutated, 'README.md'), `${readFileSync(join(mutated, 'README.md'), 'utf8')}\nfixture\n`)
  const mismatch = runNode(
    [script, '--repo', root, '--from-dir', mutated, '--remote', repo, '--source-sha', sha],
    { fail: true }
  )
  if (!mismatch.includes('different tree')) throw new Error(mismatch)
  if (git(repo, ['rev-parse', tag]) !== firstOid) throw new Error('different-tree failure moved the tag')
  if (git(repo, ['rev-parse', branch]) !== before) throw new Error('different-tree failure moved the release branch')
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
  const ref = `refs/heads/${RELEASE_BRANCH}`
  const head = spawnSync('git', ['--git-dir', repo, 'symbolic-ref', 'HEAD', ref])
  if (head.status !== 0) throw new Error(head.stderr?.toString() || `could not point HEAD at ${ref}`)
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

function assertPublicInstallForm() {
  const doc = readFileSync(join(root, 'docs/getting-started.md'), 'utf8')
  const needle = 'pnpm add git+https://github.com/tzelonpulse/dashkit.git#v'
  if (!doc.includes(needle)) throw new Error(`getting-started.md is missing ${needle}`)
  note('docs install form is the public git+https tag URL')
}

function assertDeclaredPeers(peersInManifest) {
  const declared = new Set(Object.keys(peersInManifest ?? {}))
  const expected = [
    '@adonisjs/core',
    '@adonisjs/lucid',
    '@inertiajs/react',
    '@vinejs/vine',
    'luxon',
    'react',
    'react-dom',
  ]
  for (const name of expected) {
    if (!declared.has(name)) throw new Error(`installed package is missing peer ${name}`)
  }
  note(`installed manifest declares peers ${expected.join(', ')}`)
}

function installWithoutPeers(scratch, spec) {
  const app = join(scratch, 'peers')
  mkdirSync(app)
  writeFileSync(join(app, 'package.json'), '{"name":"dashkit-peer-smoke","private":true,"version":"0.0.0"}\n')
  const env = { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' }
  delete env.CI
  runChecked('corepack', ['pnpm@10', 'add', spec], app, env)
  const installed = join(app, 'node_modules', '@tzelonpulse', 'dashkit', 'package.json')
  const pkg = JSON.parse(readFileSync(installed, 'utf8'))
  assertDeclaredPeers(pkg.peerDependencies)
  rmSync(app, { recursive: true, force: true })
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
  return fileSpec
}

function remoteRefs(repo) {
  const result = spawnSync('git', ['--git-dir', repo, 'show-ref'], { encoding: 'utf8' })
  return result.stdout ?? ''
}

function sourceFixture(dir, version) {
  mkdirSync(join(dir, 'packages/dashkit'), { recursive: true })
  gitIn(dir, ['init', '-q', '-b', 'master'])
  writeFileSync(
    join(dir, 'packages/dashkit/package.json'),
    `${JSON.stringify({ name: '@tzelonpulse/dashkit', version })}\n`
  )
  gitIn(dir, ['add', '-A'])
  gitIn(dir, ['commit', '-m', 'source'])
  const sha = gitIn(dir, ['rev-parse', 'HEAD'])
  writeFileSync(join(dir, 'packages/dashkit/note.txt'), 'other\n')
  gitIn(dir, ['add', '-A'])
  gitIn(dir, ['commit', '-m', 'other source'])
  return { sha, other: gitIn(dir, ['rev-parse', 'HEAD']) }
}

function releaseManifest(dir, version) {
  mkdirSync(join(dir, 'dist/shared'), { recursive: true })
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify(
      {
        name: '@tzelonpulse/dashkit',
        version,
        exports: { '.': './dist/index.js' },
        dependencies: { '@adonisjs/core': '^7.0.0' },
        peerDependencies: { react: '^19.0.0' },
        imports: { '#shared/*': './dist/shared/*' },
      },
      null,
      2
    )}\n`
  )
  writeFileSync(join(dir, 'dist/index.js'), 'export {}\n')
  writeFileSync(join(dir, 'dist/shared/ok.js'), 'export {}\n')
}

function seedRelease(bare, sourceSha, version, options = {}) {
  const work = mkdtempSync(join(tmpdir(), 'dashkit-seed-'))
  try {
    const from = options.from ?? sourceSha
    gitIn(work, ['init', '-q', '-b', RELEASE_BRANCH])
    writeFileSync(join(work, 'marker.txt'), options.marker ?? 'same\n')
    gitIn(work, ['add', '-A'])
    gitIn(work, ['commit', '-m', options.message ?? `release: v${version} (from ${from})`])
    const commit = gitIn(work, ['rev-parse', 'HEAD'])
    const tag = `v${version}`
    gitIn(work, ['tag', '-a', tag, '-m', tag])
    const refspecs = [`refs/tags/${tag}:refs/tags/${tag}`]
    if (options.branch !== false) refspecs.push(`${commit}:refs/heads/${RELEASE_BRANCH}`)
    gitIn(work, ['push', bare, ...refspecs])
    return commit
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

function seedBehind(bare, sourceSha, version) {
  const work = mkdtempSync(join(tmpdir(), 'dashkit-seed-behind-'))
  try {
    gitIn(work, ['init', '-q', '-b', RELEASE_BRANCH])
    writeFileSync(join(work, 'marker.txt'), 'parent\n')
    gitIn(work, ['add', '-A'])
    gitIn(work, ['commit', '-m', 'parent'])
    const parent = gitIn(work, ['rev-parse', 'HEAD'])
    gitIn(work, ['push', bare, `${parent}:refs/heads/${RELEASE_BRANCH}`])
    writeFileSync(join(work, 'marker.txt'), 'child\n')
    gitIn(work, ['add', '-A'])
    gitIn(work, ['commit', '-m', `release: v${version} (from ${sourceSha})`])
    const commit = gitIn(work, ['rev-parse', 'HEAD'])
    const tag = `v${version}`
    gitIn(work, ['tag', '-a', tag, '-m', tag])
    gitIn(work, ['push', bare, `refs/tags/${tag}:refs/tags/${tag}`])
    return { parent, commit }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

function writeRejectHook(bare) {
  const ref = `refs/heads/${RELEASE_BRANCH}`
  writeFileSync(
    join(bare, 'hooks', 'pre-receive'),
    `#!/bin/sh
while read oldrev newrev refname; do
  if [ "$refname" = "${ref}" ]; then
    echo "rejected $refname" >&2
    exit 1
  fi
done
exit 0
`,
    { mode: 0o755 }
  )
}

function assertNoRemoteChange(bare, commit, branch) {
  if (git(bare, ['rev-parse', `v9.9.9^{commit}`]) !== commit) {
    throw new Error('remote tag moved')
  }
  if (branch === null) {
    if (remoteRefs(bare).includes(`refs/heads/${RELEASE_BRANCH}`)) throw new Error('release branch was created')
    return
  }
  if (git(bare, ['rev-parse', `refs/heads/${RELEASE_BRANCH}`]) !== branch) {
    throw new Error('release branch moved')
  }
}

function runRelease(source, bare, sha) {
  return [script, '--repo', source, '--remote', bare, '--source-sha', sha]
}

function runCheck(dir, source, bare, sha, options = {}) {
  const outputPath = join(dir, 'github-output')
  const env = { ...process.env, GITHUB_OUTPUT: outputPath }
  const output = runNode([...runRelease(source, bare, sha), '--check-only'], { ...options, env })
  const skip = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : ''
  return { output, skip }
}

function assertRejectedPushLeavesNothing(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  const tree = join(dir, 'tree')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  writeRejectHook(bare)
  releaseManifest(tree, '9.9.9')
  const output = runNode(
    [script, '--repo', source, '--from-dir', tree, '--remote', bare, '--source-sha', sha],
    { fail: true }
  )
  if (!output.includes(`rejected refs/heads/${RELEASE_BRANCH}`)) throw new Error(output)
  const refs = remoteRefs(bare)
  if (refs.includes(`refs/heads/${RELEASE_BRANCH}`)) throw new Error(`branch landed\n${refs}`)
  if (refs.includes('refs/tags/')) throw new Error(`tag landed\n${refs}`)
  note(`a rejected ${RELEASE_BRANCH} push leaves neither the branch nor the tag`)
}

function assertSameTreeNoop(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const commit = seedRelease(bare, sha, '9.9.9')
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.output.includes('nothing to do')) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=true')) throw new Error(checked.skip)
  assertNoRemoteChange(bare, commit, commit)
  note(`same tag and tree is a no-op when ${RELEASE_BRANCH} contains the commit`)
}

function assertMissingBranchRepair(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const commit = seedRelease(bare, sha, '9.9.9', { branch: false })
  const checked = runCheck(dir, source, bare, sha, { fail: true })
  if (!checked.output.includes(commit)) throw new Error(checked.output)
  if (!checked.output.includes(`fast-forward ${RELEASE_BRANCH}`)) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (checked.skip.includes('skip=')) throw new Error(checked.skip)
  assertNoRemoteChange(bare, commit, null)
  note(`same tag and tree with no ${RELEASE_BRANCH} fails and names the manual repair`)
}

function assertBehindBranchDoesNotPush(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const seeded = seedBehind(bare, sha, '9.9.9')
  const checked = runCheck(dir, source, bare, sha, { fail: true })
  if (!checked.output.includes(seeded.commit)) throw new Error(checked.output)
  if (!checked.output.includes(`fast-forward ${RELEASE_BRANCH}`)) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (checked.skip.includes('skip=')) throw new Error(checked.skip)
  assertNoRemoteChange(bare, seeded.commit, seeded.parent)
  note(`same tag and tree does not fast-forward ${RELEASE_BRANCH} when it lacks the commit`)
}

function assertDifferentSourceFailsEarly(dir, source, sha, other) {
  const bare = join(dir, 'bare.git')
  const tree = join(dir, 'tree')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const commit = seedRelease(bare, sha, '9.9.9', { from: other, marker: 'different\n' })
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.output.includes(`already released from ${other}`)) throw new Error(checked.output)
  if (!checked.output.includes('nothing to release')) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=true')) throw new Error(checked.skip || checked.output)
  assertNoRemoteChange(bare, commit, commit)
  releaseManifest(tree, '9.9.9')
  const pushed = runNode(
    [script, '--repo', source, '--from-dir', tree, '--remote', bare, '--source-sha', sha],
    { fail: true }
  )
  const expected = `tag v9.9.9 was released from ${other}, not ${sha}`
  if (!pushed.includes(expected)) throw new Error(pushed)
  if (!pushed.includes('a version is released from one source')) throw new Error(pushed)
  assertNoRemoteChange(bare, commit, commit)
  note('an existing tag from another source is a check-only no-op and the push refuses it')
}

function assertCheckOnlyContinues(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.skip.includes('skip=false')) throw new Error(checked.skip || checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (remoteRefs(bare).includes('refs/')) throw new Error(remoteRefs(bare))
  note('an absent tag sets skip=false and pushes nothing')
}

function writeChangeset(dir, files) {
  const changeset = join(dir, '.changeset')
  mkdirSync(changeset, { recursive: true })
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(changeset, name), body)
  }
}

function freshSource(dir) {
  const source = join(dir, 'source')
  mkdirSync(source, { recursive: true })
  return { source, ...sourceFixture(source, '9.9.9') }
}

function commitAll(dir) {
  gitIn(dir, ['add', '-A'])
  gitIn(dir, ['commit', '-m', 'changesets'])
  return gitIn(dir, ['rev-parse', 'HEAD'])
}

function assertPendingChangesetsSkip(dir) {
  const { source } = freshSource(dir)
  writeChangeset(source, {
    'README.md': '# changesets\n',
    'config.json': '{}\n',
    'note.md': '---\n"@tzelonpulse/dashkit": minor\n---\n\nPending.\n',
  })
  const sha = commitAll(source)
  const bare = join(dir, 'bare.git')
  const tree = join(dir, 'tree')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  releaseManifest(tree, '9.9.9')
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.output.includes('pending changesets')) throw new Error(checked.output)
  if (!checked.output.includes('note.md')) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=true')) throw new Error(checked.skip || checked.output)
  const pushed = runNode([
    script,
    '--repo',
    source,
    '--from-dir',
    tree,
    '--remote',
    bare,
    '--source-sha',
    sha,
  ])
  if (!pushed.includes('pending changesets')) throw new Error(pushed)
  if (pushed.includes('pushed')) throw new Error(pushed)
  if (remoteRefs(bare).includes('refs/')) throw new Error(remoteRefs(bare))
  note('pending changesets set skip=true and push nothing')
}

function assertMissingTagPublishes(dir) {
  const { source } = freshSource(dir)
  writeChangeset(source, {
    'README.md': '# changesets\n',
    'config.json': '{}\n',
  })
  const sha = commitAll(source)
  const bare = join(dir, 'bare.git')
  const tree = join(dir, 'tree')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  releaseManifest(tree, '9.9.9')
  const checked = runCheck(dir, source, bare, sha)
  if (checked.output.includes('pending changesets')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=false')) throw new Error(checked.skip || checked.output)
  runNode(
    [script, '--repo', source, '--from-dir', tree, '--remote', bare, '--source-sha', sha],
    { inherit: true }
  )
  const branch = git(bare, ['rev-parse', `refs/heads/${RELEASE_BRANCH}`])
  if (git(bare, ['rev-parse', 'v9.9.9^{commit}']) !== branch) {
    throw new Error('tag and release branch diverged')
  }
  const message = git(bare, ['log', '-1', '--format=%s', branch])
  if (message !== `release: v9.9.9 (from ${sha})`) throw new Error(message)
  note('no pending changesets and a missing tag pushes release/dist and the tag together')
}

function assertExistingTagSkipsWhenNoChangesets(dir) {
  const { source } = freshSource(dir)
  writeChangeset(source, { 'README.md': '# changesets\n', 'config.json': '{}\n' })
  const sha = commitAll(source)
  const bare = join(dir, 'bare.git')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const commit = seedRelease(bare, sha, '9.9.9')
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.output.includes('nothing to do')) throw new Error(checked.output)
  if (checked.output.includes('pending changesets')) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=true')) throw new Error(checked.skip || checked.output)
  assertNoRemoteChange(bare, commit, commit)
  note('no pending changesets and an existing tag is a no-op')
}

function assertHandmadeTagSkips(dir, source, sha) {
  const bare = join(dir, 'bare.git')
  const tree = join(dir, 'tree')
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  const commit = seedRelease(bare, sha, '9.9.9', {
    message: 'handmade v9.9.9',
    marker: 'handmade\n',
  })
  const checked = runCheck(dir, source, bare, sha)
  if (!checked.output.includes('exists (not cut by this workflow)')) throw new Error(checked.output)
  if (!checked.output.includes('nothing to release')) throw new Error(checked.output)
  if (checked.output.includes('pnpm')) throw new Error(checked.output)
  if (!checked.skip.includes('skip=true')) throw new Error(checked.skip || checked.output)
  assertNoRemoteChange(bare, commit, commit)
  releaseManifest(tree, '9.9.9')
  const pushed = runNode(
    [script, '--repo', source, '--from-dir', tree, '--remote', bare, '--source-sha', sha],
    { fail: true }
  )
  if (!pushed.includes('already exists and points at a different tree')) throw new Error(pushed)
  assertNoRemoteChange(bare, commit, commit)
  note('a tag not cut by this workflow is a check-only no-op and the push refuses a different tree')
}

function assertReleasePushProtocol(scratch) {
  const dir = join(scratch, 'protocol')
  const source = join(dir, 'source')
  mkdirSync(source, { recursive: true })
  const commits = sourceFixture(source, '9.9.9')
  assertPendingChangesetsSkip(join(dir, 'pending'))
  assertMissingTagPublishes(join(dir, 'publish'))
  assertExistingTagSkipsWhenNoChangesets(join(dir, 'tagged'))
  assertCheckOnlyContinues(join(dir, 'continue'), source, commits.sha)
  assertRejectedPushLeavesNothing(join(dir, 'reject'), source, commits.sha)
  assertSameTreeNoop(join(dir, 'noop'), source, commits.sha)
  assertMissingBranchRepair(join(dir, 'missing'), source, commits.sha)
  assertBehindBranchDoesNotPush(join(dir, 'behind'), source, commits.sha)
  assertDifferentSourceFailsEarly(join(dir, 'different'), source, commits.sha, commits.other)
  assertHandmadeTagSkips(join(dir, 'handmade'), source, commits.sha)
}

function sourceShaWithoutChangesets() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
  if (head.status !== 0) throw new Error(head.stderr)
  const before = head.stdout.trim()
  const listed = spawnSync('git', ['ls-tree', '--name-only', before, '.changeset/'], {
    cwd: root,
    encoding: 'utf8',
  })
  if (listed.status !== 0) throw new Error(listed.stderr)
  const paths = listed.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.endsWith('.md') && !line.endsWith('/README.md'))
  if (paths.length === 0) return before
  const index = join(tmpdir(), `dashkit-smoke-index-${process.pid}`)
  const env = {
    ...process.env,
    GIT_INDEX_FILE: index,
    GIT_AUTHOR_NAME: 'dashkit-smoke',
    GIT_AUTHOR_EMAIL: 'dashkit-smoke@example.com',
    GIT_COMMITTER_NAME: 'dashkit-smoke',
    GIT_COMMITTER_EMAIL: 'dashkit-smoke@example.com',
  }
  const gitEnv = (args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env })
    if (result.status !== 0) throw new Error(result.stderr || args.join(' '))
    return result.stdout.trim()
  }
  try {
    gitEnv(['read-tree', before])
    gitEnv(['rm', '--cached', '-q', '--', ...paths])
    const tree = gitEnv(['write-tree'])
    return gitEnv(['commit-tree', tree, '-p', before, '-m', 'smoke: drop pending changesets'])
  } finally {
    rmSync(index, { force: true })
  }
}

function runSmoke(scratch) {
  const bare = join(scratch, 'bare.git')
  const tree = join(scratch, 'tree')
  assertDispatchRefGate(scratch)
  refuseGitHubPush(sourceSha())
  assertReleasePushProtocol(scratch)
  spawnSync('git', ['init', '--bare', '-q', bare], { stdio: 'inherit' })
  // HEAD still has changesets. Point the gate at a commit that does not, which
  // is what master looks like after the version PR merges. Pack uses the worktree.
  const sha = sourceShaWithoutChangesets()
  const releaseArgs = [script, '--repo', root, '--remote', bare, '--source-sha', sha]
  {
    runNode([...releaseArgs, '--out', tree], { inherit: true })
    const published = assertFirstRelease(bare, tree, sha)
    assertSameTree(bare, published.tag, published.firstOid, releaseArgs)
    assertDifferentTree(bare, scratch, tree, sha, published.tag, published.firstOid)
    assertChildRelease(bare, scratch, tree, sha, published.tag, published.first, published.firstOid)
    tagSmokeAlias(bare, published.first[0])
  }
  // A bare repo's HEAD starts on an unborn master. npm reads refs.HEAD.sha and crashes when it does not resolve.
  pointHeadAtRelease(bare)
  assertPublicInstallForm()
  const fileSpec = installConsumers(scratch, bare)
  installWithoutPeers(scratch, fileSpec)
  note('imports @tzelonpulse/dashkit and every subpath, including theme.css; types augmentation typechecks')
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
