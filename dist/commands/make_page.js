var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace';
import string from '@adonisjs/core/helpers/string';
import { fileExists, writeNewFile } from "./write_stub.js";
function pageStub(slug, title, component) {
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
`;
}
function viewStub(entity, title) {
    return `import { PanelPage, type PageProps } from '@tzelonpulse/dashkit/client'

export default function ${entity}({ page, nav }: PageProps) {
  return (
    <PanelPage page={page} nav={nav}>
      <p>${title}</p>
    </PanelPage>
  )
}
`;
}
export default class MakeDashkitPage extends BaseCommand {
    static commandName = 'make:dashkit:page';
    static description = 'Scaffold a dashkit custom page';
    static options = {};
    async run() {
        const entity = string.pascalCase(this.name);
        const file = string.snakeCase(entity);
        const slug = string.dashCase(entity);
        const title = string.titleCase(string.noCase(entity));
        const pageRelative = `app/admin/pages/${file}_page.ts`;
        const viewRelative = `inertia/pages/admin/${file}.tsx`;
        if (await fileExists(this.app.makePath(pageRelative))) {
            this.logger.error(`${pageRelative} already exists`);
            this.exitCode = 1;
            return;
        }
        if (await fileExists(this.app.makePath(viewRelative))) {
            this.logger.error(`${viewRelative} already exists`);
            this.exitCode = 1;
            return;
        }
        const wrotePage = await writeNewFile(this, pageRelative, pageStub(slug, title, `admin/${file}`));
        if (!wrotePage)
            return;
        const wroteView = await writeNewFile(this, viewRelative, viewStub(entity, title));
        if (!wroteView)
            return;
        this.logger.info(`register it in start/dashkit.ts: dashkit.register([..., ${entity}Page])`);
    }
}
__decorate([
    args.string({ description: 'Page name, e.g. Settings' })
], MakeDashkitPage.prototype, "name", void 0);
