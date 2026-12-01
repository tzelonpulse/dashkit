import { BaseCommand } from '@adonisjs/core/ace';
import type { CommandOptions } from '@adonisjs/core/types/ace';
export default class MakeDashkitRelationManager extends BaseCommand {
    static commandName: string;
    static description: string;
    static options: CommandOptions;
    name: string;
    relation: string;
    titleColumn: string;
    attach: boolean;
    run(): Promise<void>;
}
