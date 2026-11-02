import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { generateTuyauRegistry } from './generate_registry.js'
import { bootForRegistry } from './prepare.js'

export default class TuyauGenerate extends BaseCommand {
  static commandName = 'tuyau:generate'
  static description =
    'Write the Tuyau client registry (.adonisjs/client/registry) without starting the dev server'
  // Boot happens in run(), after missing env vars are filled in. startApp
  // would validate APP_KEY before we get a chance to do that.
  static options: CommandOptions = { startApp: false }

  @flags.string({
    description: 'Registry directory. Defaults to .adonisjs/client/registry',
  })
  declare output: string

  async run() {
    await bootForRegistry(this.app)
    const outputDir = await generateTuyauRegistry(this.app, this.output || undefined)
    this.logger.success(`generated ${outputDir}`)
  }
}
