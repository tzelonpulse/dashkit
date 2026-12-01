var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
// fallow-ignore-file unused-class-member -- Ace loads this class by commandName and calls run()
import { BaseCommand, args } from '@adonisjs/core/ace';
import { scaffoldComponent } from "./component_stub.js";
export default class MakeDashkitColumn extends BaseCommand {
    static commandName = 'make:dashkit:column';
    static description = 'Scaffold a dashkit custom column component';
    static options = {};
    async run() {
        await scaffoldComponent(this, 'column', this.name);
    }
}
__decorate([
    args.string({ description: 'Column name, e.g. ScoreIcon' })
], MakeDashkitColumn.prototype, "name", void 0);
