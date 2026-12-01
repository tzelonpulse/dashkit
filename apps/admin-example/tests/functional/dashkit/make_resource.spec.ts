import { readFile, rm } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'

test.group('make:dashkit:resource', () => {
  test('writes a resource that imports @tzelonpulse/dashkit', async ({ assert, cleanup }) => {
    allowConsole(/already exists/)
    const relativePath = 'app/admin/resources/widget_resource.ts'
    const absolutePath = app.makePath(relativePath)
    await rm(absolutePath, { force: true })
    cleanup(() => rm(absolutePath, { force: true }))

    const created = await ace.exec('make:dashkit:resource', ['Widget'])
    assert.notEqual(created.exitCode, 1)
    const source = await readFile(absolutePath, 'utf8')
    assert.include(source, "from '@tzelonpulse/dashkit'")

    const again = await ace.exec('make:dashkit:resource', ['Widget'])
    assert.equal(again.exitCode, 1)
    assert.equal(await readFile(absolutePath, 'utf8'), source)
  })
})
