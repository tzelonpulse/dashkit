var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args, flags } from '@adonisjs/core/ace';
import { renderThemeCss, themeNameError } from "../shared/theme_tokens.js";
import { writeNewFile } from "./write_stub.js";
export default class MakeDashkitTheme extends BaseCommand {
    static commandName = 'make:dashkit:theme';
    static description = 'Scaffold a dashkit theme (light and dark token overrides)';
    static options = {};
    async run() {
        const error = themeNameError(this.name);
        if (error) {
            this.logger.error(error);
            this.exitCode = 1;
            return;
        }
        const relativePath = `inertia/css/themes/${this.name}.css`;
        const wrote = await writeNewFile(this, relativePath, renderThemeCss(this.name), {
            overwrite: this.force,
        });
        if (!wrote)
            return;
        this.logger.info(`import it after theme.css: @import './themes/${this.name}.css'`);
        this.logger.info(`set data-theme="${this.name}" on <html>`);
    }
}
__decorate([
    args.string({ description: 'Theme name in kebab-case, e.g. ocean' })
], MakeDashkitTheme.prototype, "name", void 0);
__decorate([
    flags.boolean({ description: 'Overwrite an existing theme file' })
], MakeDashkitTheme.prototype, "force", void 0);
