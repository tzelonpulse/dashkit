import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'

const execFileAsync = promisify(execFile)

test.group('Tuyau registry command', () => {
  test('node ace tuyau:generate writes the client registry', async ({ assert, cleanup }) => {
    // Write beside the app, not over the registry Vite is already serving.
    const dir = await mkdtemp(join(tmpdir(), 'tuyau-registry-'))
    cleanup(() => rm(dir, { recursive: true, force: true }))

    await execFileAsync(process.execPath, ['ace', 'tuyau:generate', `--output=${dir}`], {
      cwd: app.makePath(),
    })

    for (const name of ['index.ts', 'schema.d.ts', 'tree.d.ts']) {
      const contents = await readFile(join(dir, name), 'utf8')
      assert.isAbove(contents.length, 0)
    }

    const index = await readFile(join(dir, 'index.ts'), 'utf8')
    assert.include(index, 'export const registry')
    assert.include(index, "pattern: '/admin/:resource'")
  })
})
