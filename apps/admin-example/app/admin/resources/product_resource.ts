import vine from '@vinejs/vine'
import { ApiSource, avg, column, count, defineResource, field, filter, group, section, sum } from '@tzelonpulse/dashkit'

const categoryOptions = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'toys', label: 'Toys' },
]

/**
 * API-backed resource (§2.5.4): rows live in the api-example service, not in
 * this app's database. Everything below `source` is byte-for-byte the same
 * DSL as a Lucid-backed resource.
 */
export default defineResource({
  name: 'products',
  nav: { group: 'Catalog' },
  // read-and-edit catalog: creating products is the upstream service's job
  authorize: ({ ability }) => ability !== 'create',
  source: new ApiSource(process.env.API_EXAMPLE_URL ?? 'http://localhost:3335/products', {
    relations: { brandId: { keyType: 'integer' } },
  }),
  transformer: (product) => ({
    name: product.name,
    description: product.description,
    category: product.category,
    // ApiSource JSON may send the decimal as a string. The money cell coerces it.
    price: product.price,
    stock: product.stock,
    featured: Boolean(product.featured),
    createdAt: product.createdAt,
  }),
  validator: vine.object({
    name: vine.string().trim().minLength(1).maxLength(255),
    description: vine.string().nullable().optional(),
    category: vine.enum(['electronics', 'kitchen', 'toys']),
  }),
  form: () => [
    section('Product', { columns: 2 }, [
      field.text('name').span(2),
      field.textarea('description').span(2),
      field.select('category').options(categoryOptions),
    ]),
  ],
  table: () => [
    column('name').sortable().summarize([count()]),
    column('category').badge(),
    column('featured').boolean(),
    column('price').money('USD').summarize([avg()]),
    column('stock').number({ decimals: 0 }).summarize([sum()]),
    column('createdAt').label('Created').dateTime().sortable(),
  ],
  groups: () => [group('category').label('Category')],
  filters: () => [
    filter.select('category').options(categoryOptions).multiple(),
    filter.ternary('featured', { trueLabel: 'Featured', falseLabel: 'Not featured' }),
    filter.checkbox('inStock').label('In stock'),
    filter.dateRange('createdAt').label('Created'),
    filter
      .form('price', [field.number('min').label('Min'), field.number('max').label('Max')])
      .label('Price'),
    filter.relation('brandId').label('Brand').multiple().emptyOption('No brand'),
  ],
})
