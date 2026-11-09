// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { scaffoldComponent } from './component_stub.ts'

export default class MakeDashkitField extends BaseCommand {
  static commandName = 'make:dashkit:field'
  static description = 'Scaffold a dashkit custom field component'
  static options: CommandOptions = {}

  @args.string({ description: 'Field name, e.g. Color' })
  declare name: string

  async run() {
    await scaffoldComponent(this, 'field', this.name)
  }
}
