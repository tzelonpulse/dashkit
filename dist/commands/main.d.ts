/**
 * Ace command loader — the contract adonisrc's `commands` array expects.
 * Metadata is serialized straight from the command classes, so there is
 * no generated commands.json to keep in sync.
 */
import MakeDashkitColumn from './make_column.ts';
export declare function getMetaData(): Promise<import("@adonisjs/core/types/ace").CommandMetaData[]>;
export declare function getCommand(metaData: {
    commandName: string;
}): Promise<typeof MakeDashkitColumn | null>;
