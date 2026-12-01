// fallow-ignore-file unused-class-member -- Ace reads commandName, flags, and run reflectively
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import string from '@adonisjs/core/helpers/string'

function stubFor(relationName: string, titleColumn: string, attach: boolean): string {
  const actions = attach
    ? `
  .actions(() => [actions.attach(), actions.detach(), actions.bulkDetach()])`
    : ''
  const actionImport = attach ? 'actions, ' : ''

  return `import { ${actionImport}relation } from '@tzelonpulse/dashkit'

export default relation.belongsToMany('${relationName}', {
  resource: '${relationName}',
  recordTitle: '${titleColumn}',
})${actions}
`
}

export default class MakeDashkitRelationManager extends BaseCommand {
  static commandName = 'make:dashkit:relation-manager'
  static description = 'Scaffold a BelongsToMany relation manager'
  static options: CommandOptions = {}

  @args.string({ description: 'Owner model, e.g. Post' })
  declare name: string

  @args.string({ description: 'Lucid relation name, e.g. tags' })
  declare relation: string

  @args.string({ description: 'Label column on the related model, e.g. name' })
  declare titleColumn: string

  @flags.boolean({ description: 'Add attach, detach, and bulk detach actions' })
  declare attach: boolean

  async run() {
    const entity = string.pascalCase(string.singular(this.name))
    const resource = string.pluralize(string.snakeCase(entity))
    const relationName = string.snakeCase(this.relation)
    const relativePath = `app/admin/relations/${resource}_${relationName}_relation.ts`
    const path = this.app.makePath(relativePath)

    await mkdir(dirname(path), { recursive: true })
    try {
      // `wx` creates the file only when it is absent, so a second run cannot
      // overwrite between a separate existence check and the write.
      await writeFile(path, stubFor(relationName, this.titleColumn, this.attach), { flag: 'wx' })
    } catch (error) {
      if (!isAlreadyExists(error)) throw error
      this.logger.error(`${relativePath} already exists`)
      this.exitCode = 1
      return
    }

    this.logger.success(`created ${relativePath}`)
    this.logger.info(
      `add it to ${entity}'s resource: relations: () => [..., (await import('#admin/relations/${resource}_${relationName}_relation')).default]`
    )
  }
}

function isAlreadyExists(error: unknown): boolean {
  return (error as { code?: string }).code === 'EEXIST'
}
