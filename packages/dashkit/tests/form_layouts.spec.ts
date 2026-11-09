import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { collectValues } from '../src/client/collect_values.ts'
import { columnVariables, GRID_COLUMN_CLASS, GRID_SPAN_CLASS } from '../src/client/layouts/columns.ts'
import { nextActiveTabs, nodeHasErrors } from '../src/client/layouts/tab_state.ts'
import {
  buildForm,
  defineResource,
  field,
  fieldset,
  grid,
  repeater,
  section,
  tab,
  tabs,
  type DataSource,
  type FormDef,
  type FormSchema,
  type SchemaNode,
} from '../src/index.ts'

const validator = vine.compile(
  vine.object({
    title: vine.string().optional(),
    body: vine.string().optional(),
    status: vine.string().optional(),
    visibility: vine.string().optional(),
    slug: vine.string().optional(),
  })
)

function resource(form: () => FormDef[]) {
  return defineResource<{ id: number }>({
    name: 'posts',
    source: {} as DataSource<{ id: number }>,
    transformer: () => ({}),
    validator,
    form,
  })
}

test.group('form layouts', () => {
  test('buildForm emits tabs, grid and fieldset nodes with their children', async ({ assert }) => {
    const schema = await buildForm(
      resource(() => [
        tabs(
          [
            tab('Content', [field.text('title')], { icon: 'file-text', badge: 2 }),
            tab('Settings', [
              grid({ columns: { sm: 1, md: 2 } }, [
                field.text('status'),
                field.text('visibility'),
              ]),
              fieldset('SEO', [field.text('slug')], { columns: 2 }),
            ]),
          ],
          { key: 'post-tabs' }
        ),
      ]),
      { operation: 'create', prefix: '/admin' }
    )

    const tabsNode = schema.layout[0] as {
      type: string
      key: string
      children: Array<{
        type: string
        key: string
        label: string
        icon?: string
        badge?: number
        children: Array<{ type: string; key: string; label?: string; columns?: unknown; children?: Array<{ key: string }> }>
      }>
    }

    assert.equal(tabsNode.type, 'tabs')
    assert.equal(tabsNode.key, 'post-tabs')
    assert.deepEqual(
      tabsNode.children.map((child) => child.key),
      ['content', 'settings']
    )
    assert.equal(tabsNode.children[0].icon, 'file-text')
    assert.equal(tabsNode.children[0].badge, 2)
    assert.deepEqual(
      tabsNode.children[0].children.map((child) => child.key),
      ['title']
    )

    const gridNode = tabsNode.children[1].children[0]
    assert.equal(gridNode.type, 'grid')
    assert.equal(gridNode.key, 'grid-0')
    assert.deepEqual(gridNode.columns, { sm: 1, md: 2 })
    assert.deepEqual(
      gridNode.children?.map((child) => child.key),
      ['status', 'visibility']
    )

    const fieldsetNode = tabsNode.children[1].children[1]
    assert.equal(fieldsetNode.type, 'fieldset')
    assert.equal(fieldsetNode.key, 'seo')
    assert.equal(fieldsetNode.label, 'SEO')
    assert.equal(fieldsetNode.columns, 2)
    assert.deepEqual(
      fieldsetNode.children?.map((child) => child.key),
      ['slug']
    )
    assert.isUndefined((tabsNode as { value?: unknown }).value)
    assert.isUndefined((gridNode as { value?: unknown }).value)
  })

  test('a layout whose children are all omitted is dropped', async ({ assert }) => {
    const schema = await buildForm(
      resource(() => [
        tabs([
          tab('Content', [field.text('title')]),
          tab('Secret', [field.text('hiddenNote')]),
        ]),
        tabs([tab('Gone', [field.text('dropped')])], { key: 'gone' }),
        grid({ columns: { sm: 1 } }, [field.text('droppedGrid')]),
        fieldset('Bye', [field.text('droppedField')]),
        section('Kept', {}, [field.text('body')]),
      ]),
      {
        operation: 'create',
        prefix: '/admin',
        omitKeys: ['hiddenNote', 'dropped', 'droppedGrid', 'droppedField'],
      }
    )

    assert.deepEqual(
      schema.layout.map((node) => node.key),
      ['tabs-0', 'kept']
    )
    const tabsNode = schema.layout[0] as { children: Array<{ key: string }> }
    assert.deepEqual(
      tabsNode.children.map((child) => child.key),
      ['content']
    )
  })

  test('duplicate field keys throw', async ({ assert }) => {
    await assert.rejects(
      () =>
        buildForm(
          resource(() => [
            tabs([
              tab('Content', [field.text('title')]),
              tab('Settings', [field.text('title')]),
            ]),
          ]),
          { operation: 'create', prefix: '/admin' }
        ),
      /duplicate field key "title" in form\(\)/
    )
  })

  test('keyless tabs in different parents and a nested tabs get distinct keys', async ({
    assert,
  }) => {
    const schema = await buildForm(
      resource(() => [
        section('One', {}, [tabs([tab('Alpha', [field.text('a')])])]),
        section('Two', {}, [
          tabs([
            tab('Beta', [field.text('b'), tabs([tab('Gamma', [field.text('c')])])]),
          ]),
        ]),
      ]),
      { operation: 'create', prefix: '/admin' }
    )

    assert.deepEqual(tabsKeys(schema.layout), ['tabs-0', 'tabs-1', 'tabs-2'])
  })

  test('building twice from the same hoisted tabs def keeps the key and leaves def.key unset', async ({
    assert,
  }) => {
    const hoisted = tabs([tab('Content', [field.text('title')])])
    const posts = resource(() => [hoisted])
    const options = { operation: 'create' as const, prefix: '/admin' }

    const first = await buildForm(posts, options)
    const second = await buildForm(posts, options)

    assert.equal(first.layout[0].key, 'tabs-0')
    assert.equal(second.layout[0].key, first.layout[0].key)
    assert.isUndefined(hoisted.key)
  })

  test('two explicit tabs keys that match throw', async ({ assert }) => {
    await assert.rejects(
      () =>
        buildForm(
          resource(() => [
            tabs([tab('Alpha', [field.text('a')])], { key: 'main' }),
            section('Wrap', {}, [tabs([tab('Beta', [field.text('b')])], { key: 'main' })]),
          ]),
          { operation: 'create', prefix: '/admin' }
        ),
      /duplicate tabs key "main"/
    )
  })

  test('duplicate layout keys among siblings throw', async ({ assert }) => {
    await assert.rejects(
      () =>
        buildForm(
          resource(() => [
            tabs([
              tab('Content', [field.text('title')]),
              tab('Content', [field.text('body')]),
            ]),
          ]),
          { operation: 'create', prefix: '/admin' }
        ),
      /duplicate layout key "content" in form\(\)/
    )
  })

  test('a repeater template may reuse a parent field key', async ({ assert }) => {
    const schema = await buildForm(
      resource(() => [field.text('title'), repeater('blocks', [field.text('title')])]),
      { operation: 'create', prefix: '/admin' }
    )

    assert.deepEqual(
      schema.layout.map((node) => node.key),
      ['title', 'blocks']
    )
  })

  test('collectValues reads fields from every tab', async ({ assert }) => {
    const schema = {
      layout: [
        {
          type: 'tabs',
          key: 'tabs-0',
          children: [
            {
              type: 'tab',
              key: 'content',
              label: 'Content',
              children: [{ type: 'text', key: 'title', value: 'Hello' }],
            },
            {
              type: 'tab',
              key: 'settings',
              label: 'Settings',
              children: [{ type: 'text', key: 'body', value: 'World' }],
            },
          ],
        },
      ],
    } as FormSchema

    assert.deepEqual(collectValues(schema), { title: 'Hello', body: 'World' })
  })

  test('nodeHasErrors is true when a nested field has an error', ({ assert }) => {
    const tabNode = {
      type: 'tab',
      key: 'settings',
      children: [
        {
          type: 'fieldset',
          key: 'seo',
          children: [{ type: 'text', key: 'slug' }],
        },
      ],
    } as SchemaNode

    assert.isTrue(nodeHasErrors(tabNode, { slug: 'Required' }))
    assert.isFalse(nodeHasErrors(tabNode, { title: 'Required' }))
  })

  test('nodeHasErrors matches a repeater row path', ({ assert }) => {
    const tabNode = {
      type: 'tab',
      key: 'content',
      children: [{ type: 'repeater', key: 'items' }],
    } as SchemaNode

    assert.isTrue(nodeHasErrors(tabNode, { 'items.0.title': 'Required' }))
    assert.isFalse(nodeHasErrors(tabNode, { 'notes.0.title': 'Required' }))
  })

  test('column variables cascade a missing breakpoint from the one below it', ({ assert }) => {
    assert.deepEqual(columnVariables(2), {
      '--dk-cols': '2',
      '--dk-cols-sm': '2',
      '--dk-cols-md': '2',
      '--dk-cols-lg': '2',
      '--dk-cols-xl': '2',
    })
    assert.deepEqual(columnVariables({ sm: 1, md: 2, lg: 3 }), {
      '--dk-cols': '1',
      '--dk-cols-sm': '1',
      '--dk-cols-md': '2',
      '--dk-cols-lg': '3',
      '--dk-cols-xl': '3',
    })
    assert.deepEqual(columnVariables({ default: 2, lg: 4 }), {
      '--dk-cols': '2',
      '--dk-cols-sm': '2',
      '--dk-cols-md': '2',
      '--dk-cols-lg': '4',
      '--dk-cols-xl': '4',
    })
    assert.equal(
      GRID_COLUMN_CLASS,
      'grid-cols-[repeat(var(--dk-cols),minmax(0,1fr))] sm:grid-cols-[repeat(var(--dk-cols-sm),minmax(0,1fr))] md:grid-cols-[repeat(var(--dk-cols-md),minmax(0,1fr))] lg:grid-cols-[repeat(var(--dk-cols-lg),minmax(0,1fr))] xl:grid-cols-[repeat(var(--dk-cols-xl),minmax(0,1fr))]'
    )
    assert.include(GRID_SPAN_CLASS, 'span_min(var(--dk-span),var(--dk-cols))')
    assert.include(GRID_SPAN_CLASS, 'md:[grid-column:span_min(var(--dk-span),var(--dk-cols-md))]')
  })

  test('nextActiveTabs keeps the active tab when that tab has an error', ({ assert }) => {
    const layout = sampleTabs()
    const current = { 'tabs-0': 'content' }

    assert.strictEqual(nextActiveTabs(layout, { title: 'Required', slug: 'Required' }, current), current)
  })

  test('nextActiveTabs jumps to the first tab in order that has an error', ({ assert }) => {
    const layout = sampleTabs()

    assert.deepEqual(nextActiveTabs(layout, { title: 'Required' }, { 'tabs-0': 'settings' }), {
      'tabs-0': 'content',
    })
  })

  test('nextActiveTabs changes only the tabs set that has an error', ({ assert }) => {
    const layout = [
      {
        type: 'tabs',
        key: 'tabs-0',
        children: [
          { type: 'tab', key: 'content', children: [{ type: 'text', key: 'title' }] },
          { type: 'tab', key: 'notes', children: [{ type: 'text', key: 'body' }] },
        ],
      },
      {
        type: 'tabs',
        key: 'tabs-1',
        children: [
          { type: 'tab', key: 'seo', children: [{ type: 'text', key: 'slug' }] },
          { type: 'tab', key: 'meta', children: [{ type: 'text', key: 'note' }] },
        ],
      },
    ] as SchemaNode[]
    const current = { 'tabs-0': 'content', 'tabs-1': 'seo' }

    assert.deepEqual(nextActiveTabs(layout, { note: 'Required' }, current), {
      'tabs-0': 'content',
      'tabs-1': 'meta',
    })
  })

  test('nextActiveTabs visits tabs nested inside another tab', ({ assert }) => {
    const layout = [
      {
        type: 'tabs',
        key: 'outer',
        children: [
          {
            type: 'tab',
            key: 'main',
            children: [
              {
                type: 'tabs',
                key: 'inner',
                children: [
                  { type: 'tab', key: 'one', children: [{ type: 'text', key: 'title' }] },
                  { type: 'tab', key: 'two', children: [{ type: 'text', key: 'slug' }] },
                ],
              },
            ],
          },
        ],
      },
    ] as SchemaNode[]

    assert.deepEqual(nextActiveTabs(layout, { slug: 'Required' }, { outer: 'main', inner: 'one' }), {
      outer: 'main',
      inner: 'two',
    })
  })
})

function tabsKeys(nodes: SchemaNode[]): string[] {
  const keys: string[] = []
  function visit(list: SchemaNode[]) {
    for (const node of list) {
      if (node.type === 'tabs') {
        keys.push(node.key)
        for (const child of node.children) visit(child.children)
        continue
      }
      if ('children' in node) visit(node.children)
    }
  }
  visit(nodes)
  return keys
}

function sampleTabs(): SchemaNode[] {
  return [
    {
      type: 'tabs',
      key: 'tabs-0',
      children: [
        { type: 'tab', key: 'content', children: [{ type: 'text', key: 'title' }] },
        { type: 'tab', key: 'notes', children: [{ type: 'text', key: 'body' }] },
        { type: 'tab', key: 'settings', children: [{ type: 'text', key: 'slug' }] },
      ],
    },
  ] as SchemaNode[]
}
