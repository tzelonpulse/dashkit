// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { renderThemeCss, themeNameError } from '../shared/theme_tokens.ts'
import { writeNewFile } from './write_stub.ts'

export default class MakeDashkitTheme extends BaseCommand {
  static commandName = 'make:dashkit:theme'
  static description = 'Scaffold a dashkit theme (light and dark token overrides)'
  static options: CommandOptions = {}

  @args.string({ description: 'Theme name in kebab-case, e.g. ocean' })
  declare name: string

  @flags.boolean({ description: 'Overwrite an existing theme file' })
  declare force: boolean

  async run() {
    const error = themeNameError(this.name)
    if (error) {
      this.logger.error(error)
      this.exitCode = 1
      return
    }

    const relativePath = `inertia/css/themes/${this.name}.css`
    const wrote = await writeNewFile(this, relativePath, renderThemeCss(this.name), {
      overwrite: this.force,
    })
    if (!wrote) return

    this.logger.info(`import it after theme.css: @import './themes/${this.name}.css'`)
    this.logger.info(`set data-theme="${this.name}" on <html>`)
  }
}
