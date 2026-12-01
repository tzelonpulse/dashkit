import { readFile, rm } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import edge from 'edge.js'

async function themeConstants(): Promise<{ themes: string[]; themeKey: string; modeKey: string }> {
  const source = await readFile(app.makePath('inertia/theme/names.ts'), 'utf8')
  const themes = source.match(/export const THEMES = \[([^\]]+)\]/)
  const themeKey = source.match(/export const THEME_STORAGE_KEY = '([^']+)'/)
  const modeKey = source.match(/export const MODE_STORAGE_KEY = '([^']+)'/)
  if (!themes || !themeKey || !modeKey) throw new Error('theme constants missing from names.ts')
  return {
    themes: [...themes[1].matchAll(/'([^']+)'/g)].map((match) => match[1]),
    themeKey: themeKey[1],
    modeKey: modeKey[1],
  }
}

test.group('theme pre-paint script', () => {
  test('the root document applies the stored theme before Vite', async ({ client, assert }) => {
    const response = await client.get('/')
    response.assertStatus(200)
    const html = response.text()
    const { themes, themeKey, modeKey } = await themeConstants()

    const scriptAt = html.indexOf(themeKey)
    assert.isAbove(scriptAt, html.indexOf('charset'))
    assert.isAbove(scriptAt, html.indexOf('viewport'))
    assert.isBelow(scriptAt, html.indexOf('/@vite/client'))
    for (const theme of themes) assert.include(html, `'${theme}'`)
    assert.include(html, themeKey)
    assert.include(html, modeKey)
    assert.include(html, 'prefers-color-scheme')
    assert.notInclude(html.slice(0, html.indexOf('</script>') + 9), 'nonce=')
  })

  test('the pre-paint script renders a nonce when one is present', async ({ assert }) => {
    const withNonce = await edge.render('partials/theme_prefs', { cspNonce: 'stubnonce94' })
    assert.include(withNonce, 'nonce="stubnonce94"')
    const { themeKey } = await themeConstants()
    assert.include(withNonce, themeKey)

    const withoutNonce = await edge.render('partials/theme_prefs', {})
    assert.notInclude(withoutNonce, 'nonce=')
    assert.include(withoutNonce, '<script>')
  })
})

test.group('make:dashkit:theme', () => {
  test('writes a theme file and refuses to overwrite it without --force', async ({
    assert,
    cleanup,
  }) => {
    allowConsole(/already exists/)
    const relativePath = 'inertia/css/themes/tide.css'
    const absolutePath = app.makePath(relativePath)
    await rm(absolutePath, { force: true })
    cleanup(() => rm(absolutePath, { force: true }))

    const created = await ace.exec('make:dashkit:theme', ['tide'])
    assert.notEqual(created.exitCode, 1)
    const first = await readFile(absolutePath, 'utf8')
    assert.include(first, '@tzelonpulse/dashkit/theme.css')
    assert.include(first, ":root[data-theme='tide']")
    assert.include(first, ":root[data-theme='tide'].dark")
    assert.include(first, '@layer base')
    assert.include(first, "@import './themes/tide.css'")
    assert.include(first, '--primary: oklch(0.205 0 0);')
    assert.include(first, '--overlay: oklch(0 0 0 / 50%);')

    const again = await ace.exec('make:dashkit:theme', ['tide'])
    assert.equal(again.exitCode, 1)
    assert.equal(await readFile(absolutePath, 'utf8'), first)

    const forced = await ace.exec('make:dashkit:theme', ['tide', '--force'])
    assert.notEqual(forced.exitCode, 1)
    assert.include(await readFile(absolutePath, 'utf8'), ":root[data-theme='tide']")
  })
})
