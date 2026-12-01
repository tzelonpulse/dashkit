// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import string from '@adonisjs/core/helpers/string'
import { writeNewFile } from './write_stub.ts'

function stubFor(exportName: string, label: string): string {
  return `import { stat } from '@tzelonpulse/dashkit'

export const ${exportName} = stat('${label}', async () => {
  // Lucid's query builder count() returns rows, not a number. The total is
  // $extras.total, and Postgres returns it as a string. A numeric string is
  // a valid stat value:
  //   const [row] = await Post.query().where('status', 'draft').count('* as total')
  //   return row.$extras.total
  return 0
})
`
}

export default class MakeDashkitWidget extends BaseCommand {
  static commandName = 'make:dashkit:widget'
  static description = 'Scaffold a dashkit stat widget'
  static options: CommandOptions = {}

  @args.string({ description: 'Widget name, e.g. DraftPosts' })
  declare name: string

  async run() {
    const entity = string.pascalCase(this.name)
    const file = string.snakeCase(entity)
    const exportName = `${string.camelCase(entity)}Widget`
    const label = string.titleCase(string.noCase(entity))
    const relativePath = `app/admin/widgets/${file}_widget.ts`
    const created = await writeNewFile(this, relativePath, stubFor(exportName, label))
    if (!created) return

    this.logger.info(`register it in start/dashkit.ts: dashkit.dashboard([${exportName}])`)
  }
}
