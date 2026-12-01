import type { BaseCommand } from '@adonisjs/core/ace';
type Kind = 'field' | 'column' | 'entry';
export declare function scaffoldComponent(command: BaseCommand, kind: Kind, name: string): Promise<void>;
export {};
