import { fileURLToPath } from 'node:url'
import { test } from '@japa/runner'
import { compile } from '@tailwindcss/node'
// `@import 'tailwindcss'` in the fixture resolves this package. The import
// keeps the direct dependency visible to the dependency graph.
import 'tailwindcss'

const packageRoot = fileURLToPath(new URL('..', import.meta.url))
const themePath = fileURLToPath(new URL('../src/client/theme.css', import.meta.url))

const DASHKIT_PRIMARY = '--primary: oklch(0.205 0 0)'
const DASHKIT_RADIUS = '--radius: 0.625rem'
const CONSUMER_PRIMARY = '--primary: oklch(0.55 0.2 260)'
const CONSUMER_RADIUS = '--radius: 0.99rem'

async function built(extra: string, candidates: string[] = []): Promise<string> {
  const input = `@import 'tailwindcss';\n@import '${themePath}';\n${extra}\n`
  const compiler = await compile(input, {
    base: packageRoot,
    onDependency() {},
  })
  return compiler.build(candidates)
}

function layerRanges(css: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = []
  let from = 0
  while (from < css.length) {
    const at = css.indexOf('@layer base', from)
    if (at < 0) break
    const open = css.indexOf('{', at)
    let depth = 0
    let end = open
    for (let index = open; index < css.length; index++) {
      if (css[index] === '{') depth++
      else if (css[index] === '}') {
        depth--
        if (depth === 0) {
          end = index
          break
        }
      }
    }
    ranges.push({ start: at, end })
    from = end + 1
  }
  return ranges
}

function enclosing(css: string, needle: string): { start: number; end: number } | null {
  const index = css.indexOf(needle)
  if (index < 0) return null
  return layerRanges(css).find((range) => index > range.start && index < range.end) ?? null
}

test.group('theme cascade', () => {
  test('a later --primary and --radius override wins inside or outside @layer base', async ({
    assert,
  }) => {
    const unlayered = await built(`:root { ${CONSUMER_PRIMARY}; ${CONSUMER_RADIUS}; }`)
    const layered = await built(
      `@layer base {\n  :root { ${CONSUMER_PRIMARY}; ${CONSUMER_RADIUS}; }\n}`
    )

    for (const css of [unlayered, layered]) {
      const dashkitPrimary = enclosing(css, DASHKIT_PRIMARY)
      const dashkitRadius = enclosing(css, DASHKIT_RADIUS)
      assert.exists(dashkitPrimary)
      assert.exists(dashkitRadius)
      assert.isAbove(css.indexOf(CONSUMER_PRIMARY), css.indexOf(DASHKIT_PRIMARY))
      assert.isAbove(css.indexOf(CONSUMER_RADIUS), css.indexOf(DASHKIT_RADIUS))
    }

    assert.isNull(enclosing(unlayered, CONSUMER_PRIMARY))
    assert.isNull(enclosing(unlayered, CONSUMER_RADIUS))

    const consumerLayer = enclosing(layered, CONSUMER_PRIMARY)
    assert.exists(consumerLayer)
    assert.isAbove(consumerLayer!.start, layered.indexOf(DASHKIT_PRIMARY))
    assert.exists(enclosing(layered, CONSUMER_RADIUS))
  })

  test('dark: utilities follow the .dark class', async ({ assert }) => {
    const css = await built('', ['dark:bg-primary'])
    assert.include(css, '&:where(.dark, .dark *)')
    assert.notInclude(css, 'prefers-color-scheme')
  })

  test('font-heading uses --font-heading and falls back to --font-sans', async ({ assert }) => {
    const css = await built('', ['font-heading'])
    assert.include(css, 'font-family: var(--font-heading, var(--font-sans));')
  })
})
