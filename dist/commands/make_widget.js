var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace';
import string from '@adonisjs/core/helpers/string';
import { writeNewFile } from "./write_stub.js";
function stubFor(exportName, label) {
    return `import { stat } from '@tzelonpulse/dashkit'

export const ${exportName} = stat('${label}', async () => {
  // Lucid's query builder count() returns rows, not a number. The total is
  // $extras.total, and Postgres returns it as a string. A numeric string is
  // a valid stat value:
  //   const [row] = await Post.query().where('status', 'draft').count('* as total')
  //   return row.$extras.total
  return 0
})
`;
}
export default class MakeDashkitWidget extends BaseCommand {
    static commandName = 'make:dashkit:widget';
    static description = 'Scaffold a dashkit stat widget';
    static options = {};
    async run() {
        const entity = string.pascalCase(this.name);
        const file = string.snakeCase(entity);
        const exportName = `${string.camelCase(entity)}Widget`;
        const label = string.titleCase(string.noCase(entity));
        const relativePath = `app/admin/widgets/${file}_widget.ts`;
        const created = await writeNewFile(this, relativePath, stubFor(exportName, label));
        if (!created)
            return;
        this.logger.info(`register it in start/dashkit.ts: dashkit.dashboard([${exportName}])`);
    }
}
__decorate([
    args.string({ description: 'Widget name, e.g. DraftPosts' })
], MakeDashkitWidget.prototype, "name", void 0);
