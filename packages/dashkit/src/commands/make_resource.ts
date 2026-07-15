import { access, mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import string from '@adonisjs/core/helpers/string'

function stubFor(entity: string, modelFile: string, slug: string): string {
  return `import vine from '@vinejs/vine'
import ${entity} from '#models/${modelFile}'
import { LucidSource, column, defineResource, field, section } from 'dashkit'

export default defineResource<${entity}>({
  name: '${slug}',
  source: new LucidSource(${entity}, {
    searchable: [],
    // relations: { someId: { model: () => Related, labelColumn: 'name' } },
  }),
  transformer: (record) => ({
    // serialized values the form and table consume — always JSON-safe
    id: record.id,
  }),
  validator: vine.object({
    // the validation authority for create/update (raw schema is fine)
  }),
  form: () => [
    section('Details', { columns: 2 }, [
      // field.text('title').span(2),
      // field.select('status').options([...]).reactive(),
      // field.relation('someId').searchable(),
    ]),
  ],
  table: () => [
    // column('title').sortable(),
    // column('createdAt').dateTime().sortable(),
  ],
  // actions: () => [
  //   action<${entity}>('delete')
  //     .color('danger')
  //     .confirm({ heading: 'Delete ${slug.slice(0, -1)}?', submit: 'Delete' })
  //     .run(async ({ record, source, notify }) => {
  //       await source.delete(record!.id)
  //       notify.success('Deleted')
  //       return { redirect: '/admin/${slug}' }
  //     }),
  // ],
})
`
}

export default class MakeDashkitResource extends BaseCommand {
  static commandName = 'make:dashkit:resource'
  static description = 'Scaffold a dashkit resource definition'
  static options: CommandOptions = {}

  @args.string({ description: 'Model name, e.g. Post' })
  declare name: string

  async run() {
    const entity = string.pascalCase(string.singular(this.name))
    const modelFile = string.snakeCase(entity)
    const slug = string.pluralize(string.snakeCase(entity))
    const relativePath = `app/admin/resources/${modelFile}_resource.ts`
    const path = this.app.makePath(relativePath)

    const alreadyExists = await access(path)
      .then(() => true)
      .catch(() => false)
    if (alreadyExists) {
      this.logger.error(`${relativePath} already exists`)
      this.exitCode = 1
      return
    }

    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, stubFor(entity, modelFile, slug))

    this.logger.success(`created ${relativePath}`)
    this.logger.info(
      `register it in start/dashkit.ts: dashkit.register([..., ${entity}Resource])`
    )
  }
}
