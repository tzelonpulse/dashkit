import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'

test.group('console guard', () => {
  test('allowConsole permits one matching warning', () => {
    allowConsole(/allowed warning/)
    console.warn('allowed warning')
  })
})
