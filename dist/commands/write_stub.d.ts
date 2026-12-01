import type { BaseCommand } from '@adonisjs/core/ace';
export declare function fileExists(path: string): Promise<boolean>;
/**
 * Writes a scaffold file. An existing path is left untouched and the
 * command exits 1, unless `overwrite` is set.
 */
export declare function writeNewFile(command: BaseCommand, relativePath: string, contents: string, options?: {
    overwrite?: boolean;
}): Promise<boolean>;
