/**
 * Ace command loader — the contract adonisrc's `commands` array expects.
 * Metadata is serialized straight from the command classes, so there is
 * no generated commands.json to keep in sync.
 */
import MakeDashkitPage from './make_page.ts'
import MakeDashkitResource from './make_resource.ts'

const commands = [MakeDashkitResource, MakeDashkitPage]

export async function getMetaData() {
  return commands.map((command) => command.serialize())
}

export async function getCommand(metaData: { commandName: string }) {
  return commands.find((command) => command.commandName === metaData.commandName) ?? null
}
