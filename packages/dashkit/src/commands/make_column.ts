// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { scaffoldComponent } from './component_stub.ts'

export default class MakeDashkitColumn extends BaseCommand {
  static commandName = 'make:dashkit:column'
  static description = 'Scaffold a dashkit custom column component'
  static options: CommandOptions = {}

  @args.string({ description: 'Column name, e.g. ScoreIcon' })
  declare name: string

  async run() {
    await scaffoldComponent(this, 'column', this.name)
  }
}
