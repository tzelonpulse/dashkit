import { test } from '@japa/runner'
import { isLucideIconName } from '../src/client/cells/icons.ts'
import { UNMAPPED_BADGE_VARIANT, columnColorBadgeVariant } from '../src/client/cells/colors.ts'

test.group('column icons', () => {
  test('any lucide icon name resolves, and an unknown name does not', ({ assert }) => {
    assert.isTrue(isLucideIconName('zoom-in'))
    assert.isTrue(isLucideIconName('globe'))
    assert.isTrue(isLucideIconName('lock'))
    assert.isFalse(isLucideIconName('not-an-icon'))
    assert.isFalse(isLucideIconName('toString'))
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
