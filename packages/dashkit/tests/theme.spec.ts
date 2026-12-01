import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { test } from '@japa/runner'
import { THEME_TOKENS, renderThemeCss, themeNameError } from '../src/shared/theme_tokens.ts'

const clientRoot = new URL('../src/client/', import.meta.url)

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

function topBlocks(source: string): Array<{ selector: string; inner: string }> {
  const blocks: Array<{ selector: string; inner: string }> = []
  let cursor = 0
  while (cursor < source.length) {
    const open = source.indexOf('{', cursor)
    if (open < 0) break
    let depth = 0
    let end = -1
    for (let index = open; index < source.length; index++) {
      if (source[index] === '{') depth++
      else if (source[index] === '}') {
        depth--
        if (depth === 0) {
          end = index
          break
        }
      }
    }
    if (end < 0) break
    blocks.push({
      selector: source.slice(cursor, open).replace(/\s+/g, ' ').trim(),
      inner: source.slice(open + 1, end),
    })
    cursor = end + 1
  }
  return blocks
}

function declarations(inner: string): Array<[string, string]> {
  const entries: Array<[string, string]> = []
  let current = ''
  let depth = 0
  const flush = () => {
    const trimmed = current.trim()
    current = ''
    if (!trimmed.startsWith('--')) return
    const colon = trimmed.indexOf(':')
    entries.push([trimmed.slice(0, colon).trim(), trimmed.slice(colon + 1).trim()])
  }
  for (const char of inner) {
    if (char === '(') depth++
    else if (char === ')') depth--
    if (char === ';' && depth === 0) {
      flush()
      continue
    }
    current += char
  }
  flush()
  return entries
}

function layerBlock(css: string, selector: string): string {
  const layer = topBlocks(stripComments(css)).find((block) => block.selector === '@layer base')
  if (!layer) throw new Error('missing @layer base')
  const match = topBlocks(layer.inner).find((block) => block.selector === selector)
  if (!match) throw new Error(`missing ${selector}`)
  return match.inner
}

function listed(mode: 'light' | 'dark'): Array<[string, string]> {
  return THEME_TOKENS.flatMap((token) => {
    const value = mode === 'light' ? token.light : token.dark
    return value === undefined ? [] : [[token.name, value] as [string, string]]
  })
}

async function sourceFiles(directory: URL): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      if (entry.isDirectory()) return sourceFiles(new URL(`${entry.name}/`, directory))
      const path = fileURLToPath(new URL(entry.name, directory))
      return path.endsWith('.ts') || path.endsWith('.tsx') || path.endsWith('.css') ? [path] : []
    })
  )
  return nested.flat()
}

test.group('theme contract', () => {
  test('theme.css and docs/theming.md match the token list', async ({ assert }) => {
    const css = await readFile(new URL('../src/client/theme.css', import.meta.url), 'utf8')
    const docs = await readFile(new URL('../../../docs/theming.md', import.meta.url), 'utf8')

    assert.deepEqual(declarations(layerBlock(css, ':root')), listed('light'))
    assert.deepEqual(declarations(layerBlock(css, '.dark')), listed('dark'))
    assert.include(css, '@custom-variant dark (&:where(.dark, .dark *));')
    assert.include(css, '@utility font-heading')
    assert.include(css, 'font-family: var(--font-heading, var(--font-sans));')

    const theme = topBlocks(stripComments(css)).find((block) => block.selector === '@theme inline')
    assert.exists(theme)
    for (const token of THEME_TOKENS) {
      assert.include(docs, `\`${token.name}\``)
      if (token.name === '--radius') continue
      assert.include(theme!.inner, `--color-${token.name.slice(2)}: var(${token.name});`)
    }
    assert.include(docs, '`--font-sans`')
    assert.include(docs, '`--font-heading`')
    assert.notInclude(theme!.inner, 'font-heading')
    assert.notInclude(theme!.inner, '--font-sans')
    assert.include(theme!.inner, '--radius-sm: calc(var(--radius) - 4px);')
    assert.include(theme!.inner, '--radius-md: calc(var(--radius) - 2px);')
    assert.include(theme!.inner, '--radius-lg: var(--radius);')
    assert.include(theme!.inner, '--radius-xl: calc(var(--radius) + 4px);')
  })
})

test.group('make:dashkit:theme output', () => {
  test('names a kebab-case theme and rejects default', ({ assert }) => {
    assert.isNull(themeNameError('ocean'))
    assert.isNull(themeNameError('cool-2'))
    assert.isNull(themeNameError('a'))
    assert.match(themeNameError('default') ?? '', /default/)
    assert.match(themeNameError('Ocean') ?? '', /kebab-case/)
    assert.match(themeNameError('ocean_blue') ?? '', /kebab-case/)
    assert.match(themeNameError('-ocean') ?? '', /kebab-case/)
    assert.match(themeNameError('ocean-') ?? '', /kebab-case/)
    assert.match(themeNameError('1ocean') ?? '', /kebab-case/)
  })

  test('emits every token for light and dark inside @layer base', ({ assert }) => {
    const css = renderThemeCss('ocean')
    assert.include(css, '@tzelonpulse/dashkit/theme.css')
    assert.include(css, '@layer base')
    assert.include(css, ":root[data-theme='ocean']")
    assert.include(css, ":root[data-theme='ocean'].dark")
    assert.include(css, "@import './themes/ocean.css'")
    assert.include(css, 'data-theme="ocean"')
    assert.include(css, "/* --font-sans: 'Inter', sans-serif; */")
    assert.include(css, "/* --font-heading: 'Source Serif 4', serif; */")
    assert.deepEqual(declarations(layerBlock(css, ":root[data-theme='ocean']")), listed('light'))
    assert.deepEqual(declarations(layerBlock(css, ":root[data-theme='ocean'].dark")), listed('dark'))
    assert.throws(() => renderThemeCss('default'), /default/)
  })
})

const PALETTE =
  /(?:^|[^A-Za-z0-9-])(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|divide|accent|caret|shadow)-(?:black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{1,3})?(?:\/\d{1,3})?(?=$|[^A-Za-z0-9-])/g

test.group('client theme lint', () => {
  test('every portaled content root carries data-dashkit', async ({ assert }) => {
    const files = (await sourceFiles(new URL('ui/', clientRoot))).filter((file) => file.endsWith('.tsx'))
    const misses: string[] = []
    for (const file of files) {
      const source = await readFile(file, 'utf8')
      const opener = /<([A-Za-z0-9.]*(?:\.Portal|Portal))\b([^>]*)>/g
      for (const match of source.matchAll(opener)) {
        const attrs = match[2] ?? ''
        if (attrs.trimEnd().endsWith('/')) continue
        const closeAt = source.indexOf(`</${match[1]}>`, match.index ?? 0)
        const block = source.slice(match.index ?? 0, closeAt)
        if (!block.includes('data-dashkit')) misses.push(`${file} <${match[1]}>`)
      }
    }
    assert.deepEqual(misses, [])
  })

  test('client source has no palette, black, or white color utilities', async ({ assert }) => {
    const allow = fileURLToPath(new URL('cells/colors.ts', clientRoot))
    const hits: string[] = []
    for (const file of await sourceFiles(clientRoot)) {
      if (file === allow) continue
      const source = await readFile(file, 'utf8')
      const matches = source.match(PALETTE)
      if (matches) hits.push(`${file}: ${matches.join(', ')}`)
    }
    assert.deepEqual(hits, [])
  })
})
