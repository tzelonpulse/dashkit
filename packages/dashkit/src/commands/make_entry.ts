// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { scaffoldComponent } from './component_stub.ts'

export default class MakeDashkitEntry extends BaseCommand {
  static commandName = 'make:dashkit:entry'
  static description = 'Scaffold a dashkit custom entry component'
  static options: CommandOptions = {}

  @args.string({ description: 'Entry name, e.g. PillarSummary' })
  declare name: string

  async run() {
    await scaffoldComponent(this, 'entry', this.name)
  }
}
