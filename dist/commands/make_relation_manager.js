var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
// fallow-ignore-file unused-class-member -- Ace reads commandName, flags, and run reflectively
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { BaseCommand, args, flags } from '@adonisjs/core/ace';
import string from '@adonisjs/core/helpers/string';
function stubFor(relationName, titleColumn, attach) {
    const actions = attach
        ? `
  .actions(() => [actions.attach(), actions.detach(), actions.bulkDetach()])`
        : '';
    const actionImport = attach ? 'actions, ' : '';
    return `import { ${actionImport}relation } from '@tzelonpulse/dashkit'

export default relation.belongsToMany('${relationName}', {
  resource: '${relationName}',
  recordTitle: '${titleColumn}',
})${actions}
`;
}
export default class MakeDashkitRelationManager extends BaseCommand {
    static commandName = 'make:dashkit:relation-manager';
    static description = 'Scaffold a BelongsToMany relation manager';
    static options = {};
    async run() {
        const entity = string.pascalCase(string.singular(this.name));
        const resource = string.pluralize(string.snakeCase(entity));
        const relationName = string.snakeCase(this.relation);
        const relativePath = `app/admin/relations/${resource}_${relationName}_relation.ts`;
        const path = this.app.makePath(relativePath);
        await mkdir(dirname(path), { recursive: true });
        try {
            // `wx` creates the file only when it is absent, so a second run cannot
            // overwrite between a separate existence check and the write.
            await writeFile(path, stubFor(relationName, this.titleColumn, this.attach), { flag: 'wx' });
        }
        catch (error) {
            if (!isAlreadyExists(error))
                throw error;
            this.logger.error(`${relativePath} already exists`);
            this.exitCode = 1;
            return;
        }
        this.logger.success(`created ${relativePath}`);
        this.logger.info(`add it to ${entity}'s resource: relations: () => [..., (await import('#admin/relations/${resource}_${relationName}_relation')).default]`);
    }
}
__decorate([
    args.string({ description: 'Owner model, e.g. Post' })
], MakeDashkitRelationManager.prototype, "name", void 0);
__decorate([
    args.string({ description: 'Lucid relation name, e.g. tags' })
], MakeDashkitRelationManager.prototype, "relation", void 0);
__decorate([
    args.string({ description: 'Label column on the related model, e.g. name' })
], MakeDashkitRelationManager.prototype, "titleColumn", void 0);
__decorate([
    flags.boolean({ description: 'Add attach, detach, and bulk detach actions' })
], MakeDashkitRelationManager.prototype, "attach", void 0);
function isAlreadyExists(error) {
    return error.code === 'EEXIST';
}
