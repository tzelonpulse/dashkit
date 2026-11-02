import { execFile } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { hooks } from '@adonisjs/core/app'

const execFileAsync = promisify(execFile)

/**
 * `node ace build` runs Vite, which imports `@generated/registry`.
 * Generate it before the asset build. The dev server is not involved.
 */
export default hooks.buildStarting(async () => {
  const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
  await execFileAsync(process.execPath, ['ace', 'tuyau:generate'], {
    cwd: appRoot,
  })
})
