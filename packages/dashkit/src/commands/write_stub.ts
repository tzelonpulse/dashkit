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
 * command exits 1, unless `overwrite` is set.
 */
export async function writeNewFile(
  command: BaseCommand,
  relativePath: string,
  contents: string,
  options?: { overwrite?: boolean }
): Promise<boolean> {
  const absolutePath = command.app.makePath(relativePath)
  const exists = await fileExists(absolutePath)
  if (exists && !options?.overwrite) {
    command.logger.error(`${relativePath} already exists`)
    command.exitCode = 1
    return false
  }

  await mkdir(dirname(absolutePath), { recursive: true })
  await writeFile(absolutePath, contents)
  command.logger.success(`${exists ? 'updated' : 'created'} ${relativePath}`)
  return true
}
