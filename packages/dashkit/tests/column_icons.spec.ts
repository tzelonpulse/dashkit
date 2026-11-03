import { test } from '@japa/runner'
import { ICON_NAMES } from '../src/columns.ts'
import { COLUMN_ICONS } from '../src/client/cells/icons.ts'
import { UNMAPPED_BADGE_VARIANT, columnColorBadgeVariant } from '../src/client/cells/colors.ts'

test.group('column icon allow-list', () => {
  test('ICON_NAMES and the client icon map list the same names', ({ assert }) => {
    assert.deepEqual(Object.keys(COLUMN_ICONS).sort(), [...ICON_NAMES].sort())
    assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length)
  })

  test('unmapped badge colors use the current secondary variant, not shadcn default', ({
    assert,
  }) => {
    assert.equal(UNMAPPED_BADGE_VARIANT, 'secondary')
    assert.notEqual(UNMAPPED_BADGE_VARIANT, 'default')
    assert.equal(columnColorBadgeVariant.gray, 'secondary')
    assert.equal(columnColorBadgeVariant.success, 'success')
    assert.equal(columnColorBadgeVariant.danger, 'destructive')
  })
})
