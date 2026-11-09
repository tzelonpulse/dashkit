import { access, mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { BaseCommand } from '@adonisjs/core/ace'

export async function fileExists(path: string): Promise<boolean> {
  return access(path)
    .then(() => true)
    .catch(() => false)
}

/**
 * Writes a scaffold file. An existing path is left untouched and the
 * command exits 1.
 */
export async function writeNewFile(
  command: BaseCommand,
  relativePath: string,
  contents: string
): Promise<boolean> {
  const absolutePath = command.app.makePath(relativePath)
  if (await fileExists(absolutePath)) {
    command.logger.error(`${relativePath} already exists`)
    command.exitCode = 1
    return false
  }

  await mkdir(dirname(absolutePath), { recursive: true })
  await writeFile(absolutePath, contents)
  command.logger.success(`created ${relativePath}`)
  return true
}
