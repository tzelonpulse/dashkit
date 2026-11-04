import { test } from '@japa/runner'
import { allowConsole } from './console_guard.ts'

test.group('console guard', () => {
  test('allowConsole permits one matching warning', () => {
    allowConsole(/allowed warning/)
    console.warn('allowed warning')
  })
})
