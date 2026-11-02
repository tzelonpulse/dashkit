/**
 * Ace command loader. Registered from adonisrc `commands` instead of the
 * `./commands` directory: that scanner rejects every local command in this
 * ace version ("Invalid URL" while resolving its JSON schema $ref).
 */
import TuyauGenerate from '../app/tuyau/command.js'

const commands = [TuyauGenerate]

export async function getMetaData() {
  return commands.map((command) => command.serialize())
}

export async function getCommand(metaData: { commandName: string }) {
  return commands.find((command) => command.commandName === metaData.commandName) ?? null
}
