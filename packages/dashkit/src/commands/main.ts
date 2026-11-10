/**
 * Ace command loader — the contract adonisrc's `commands` array expects.
 * Metadata is serialized straight from the command classes, so there is
 * no generated commands.json to keep in sync.
 */
import MakeDashkitColumn from './make_column.ts'
import MakeDashkitEntry from './make_entry.ts'
import MakeDashkitField from './make_field.ts'
import MakeDashkitPage from './make_page.ts'
import MakeDashkitRelationManager from './make_relation_manager.ts'
import MakeDashkitResource from './make_resource.ts'
import MakeDashkitTheme from './make_theme.ts'
import MakeDashkitWidget from './make_widget.ts'

const commands = [
  MakeDashkitResource,
  MakeDashkitPage,
  MakeDashkitRelationManager,
  MakeDashkitField,
  MakeDashkitColumn,
  MakeDashkitEntry,
  MakeDashkitWidget,
  MakeDashkitTheme,
]

export async function getMetaData() {
  return commands.map((command) => command.serialize())
}

export async function getCommand(metaData: { commandName: string }) {
  return commands.find((command) => command.commandName === metaData.commandName) ?? null
}
