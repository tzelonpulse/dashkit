import { test } from '@japa/runner'
import { iconCellContent } from '../src/client/cells/icon_cell.ts'
import {
  UNMAPPED_BADGE_VARIANT,
  columnColorBadgeVariant,
  hexBadgeStyle,
} from '../src/client/cells/colors.ts'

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

  test('hex badge text is the candidate with the higher WCAG contrast', ({ assert }) => {
    assert.equal(hexBadgeStyle('#f59e0b').color, '#1c1917')
    assert.equal(hexBadgeStyle('#14b8a6').color, '#1c1917')
    assert.equal(hexBadgeStyle('#fff').color, '#1c1917')
    assert.equal(hexBadgeStyle('#000').color, '#ffffff')
    assert.equal(hexBadgeStyle('#f59e0b').backgroundColor, '#f59e0b')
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
