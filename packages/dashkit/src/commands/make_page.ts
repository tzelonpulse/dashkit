// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import string from '@adonisjs/core/helpers/string'
import { fileExists, writeNewFile } from './write_stub.ts'

function pageStub(slug: string, title: string, component: string): string {
  return `import { definePage } from '@tzelonpulse/dashkit'

export default definePage({
  slug: '${slug}',
  title: '${title}',
  component: '${component}',
  // authorize: bouncerPolicy(SomePolicy), // ability "access"
  props: async () => ({
    // JSON-safe values. This runs only after authorize allows access.
  }),
})
`
}

function viewStub(entity: string, title: string): string {
  return `import { PanelPage, type PageProps } from '@tzelonpulse/dashkit/client'

export default function ${entity}({ page, nav }: PageProps) {
  return (
    <PanelPage page={page} nav={nav}>
      <p>${title}</p>
    </PanelPage>
  )
}
`
}

export default class MakeDashkitPage extends BaseCommand {
  static commandName = 'make:dashkit:page'
  static description = 'Scaffold a dashkit custom page'
  static options: CommandOptions = {}

  @args.string({ description: 'Page name, e.g. Settings' })
  declare name: string

  async run() {
    const entity = string.pascalCase(this.name)
    const file = string.snakeCase(entity)
    const slug = string.dashCase(entity)
    const title = string.titleCase(string.noCase(entity))
    const pageRelative = `app/admin/pages/${file}_page.ts`
    const viewRelative = `inertia/pages/admin/${file}.tsx`

    if (await fileExists(this.app.makePath(pageRelative))) {
      this.logger.error(`${pageRelative} already exists`)
      this.exitCode = 1
      return
    }
    if (await fileExists(this.app.makePath(viewRelative))) {
      this.logger.error(`${viewRelative} already exists`)
      this.exitCode = 1
      return
    }

    const wrotePage = await writeNewFile(
      this,
      pageRelative,
      pageStub(slug, title, `admin/${file}`)
    )
    if (!wrotePage) return
    const wroteView = await writeNewFile(this, viewRelative, viewStub(entity, title))
    if (!wroteView) return

    this.logger.info(
      `register it in start/dashkit.ts: dashkit.register([..., ${entity}Page])`
    )
  }
}
