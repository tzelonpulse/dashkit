/**
 * Ace command loader — the contract adonisrc's `commands` array expects.
 * Metadata is serialized straight from the command classes, so there is
 * no generated commands.json to keep in sync.
 */
import MakeDashkitColumn from "./make_column.js";
import MakeDashkitEntry from "./make_entry.js";
import MakeDashkitField from "./make_field.js";
import MakeDashkitPage from "./make_page.js";
import MakeDashkitRelationManager from "./make_relation_manager.js";
import MakeDashkitResource from "./make_resource.js";
import MakeDashkitTheme from "./make_theme.js";
import MakeDashkitWidget from "./make_widget.js";
const commands = [
    MakeDashkitResource,
    MakeDashkitPage,
    MakeDashkitRelationManager,
    MakeDashkitField,
    MakeDashkitColumn,
    MakeDashkitEntry,
    MakeDashkitWidget,
    MakeDashkitTheme,
];
export async function getMetaData() {
    return commands.map((command) => command.serialize());
}
export async function getCommand(metaData) {
    return commands.find((command) => command.commandName === metaData.commandName) ?? null;
}
