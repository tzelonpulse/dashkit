var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { BaseCommand, args } from '@adonisjs/core/ace';
import string from '@adonisjs/core/helpers/string';
import { writeNewFile } from "./write_stub.js";
function stubFor(entity, modelFile, slug) {
    return `import vine from '@vinejs/vine'
import ${entity} from '#models/${modelFile}'
import { LucidSource, column, defineResource, field, section } from '@tzelonpulse/dashkit'

export default defineResource({
  name: '${slug}',
  source: new LucidSource(${entity}, {
    searchable: [],
    // relations: { someId: { model: () => Related, labelColumn: 'name' } },
  }),
  transformer: (record) => ({
    // serialized values the form and table consume — always JSON-safe
    id: record.id,
  }),
  validator: vine.object({
    // the validation authority for create/update (raw schema is fine)
  }),
  form: () => [
    section('Details', { columns: 2 }, [
      // field.text('title').span(2),
      // field.select('status').options([...]).reactive(),
      // field.relation('someId').searchable(),
    ]),
  ],
  table: () => [
    // column('title').sortable(),
    // column('createdAt').dateTime().sortable(),
  ],
  // actions: () => [
  //   action<${entity}>('delete')
  //     .color('danger')
  //     .confirm({ heading: 'Delete ${slug.slice(0, -1)}?', submit: 'Delete' })
  //     .run(async ({ record, source, notify }) => {
  //       await source.delete(record!.id)
  //       notify.success('Deleted')
  //       return { redirect: '/admin/${slug}' }
  //     }),
  // ],
})
`;
}
export default class MakeDashkitResource extends BaseCommand {
    static commandName = 'make:dashkit:resource';
    static description = 'Scaffold a dashkit resource definition';
    static options = {};
    async run() {
        const entity = string.pascalCase(string.singular(this.name));
        const modelFile = string.snakeCase(entity);
        const slug = string.pluralize(string.snakeCase(entity));
        const relativePath = `app/admin/resources/${modelFile}_resource.ts`;
        const created = await writeNewFile(this, relativePath, stubFor(entity, modelFile, slug));
        if (!created)
            return;
        this.logger.info(`register it in start/dashkit.ts: dashkit.register([..., ${entity}Resource])`);
    }
}
__decorate([
    args.string({ description: 'Model name, e.g. Post' })
], MakeDashkitResource.prototype, "name", void 0);
