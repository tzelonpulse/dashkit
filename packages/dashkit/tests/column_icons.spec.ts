import { test } from '@japa/runner'
import { iconCellContent } from '../src/client/cells/icon_cell.ts'
import { UNMAPPED_BADGE_VARIANT, columnColorBadgeVariant } from '../src/client/cells/colors.ts'

test.group('column icons', () => {
  test('a value with no map entry renders as text', ({ assert }) => {
    assert.deepEqual(iconCellContent('members', { public: 'globe', private: 'lock' }), {
      kind: 'text',
      text: 'members',
    })
    assert.deepEqual(iconCellContent('public', { public: 'globe' }), {
      kind: 'icon',
      name: 'globe',
    })
    assert.deepEqual(iconCellContent(null, { public: 'globe' }), { kind: 'empty' })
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
