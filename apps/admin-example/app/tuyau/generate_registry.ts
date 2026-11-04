import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RoutesScanner } from '@adonisjs/assembler/routes_scanner'
import { generateRegistry } from '@tuyau/core/hooks'

/**
 * The assembler only writes `.adonisjs/client/registry` from the dev server's
 * `routesScanned` hook. Test and build never fire that hook, so this drives
 * the same scanner and Tuyau writer without `node ace serve`.
 *
 * The hook object and `devServer.ui.logger` below are not a public API.
 * Written against `@tuyau/core` 1.3.0 (`generateRegistry` from
 * `@tuyau/core/hooks`) and `@adonisjs/assembler` 8.6.0 (`RoutesScanner`
 * from `@adonisjs/assembler/routes_scanner`). Those are the versions
 * resolved from admin-example's `^1.3.0` and `^8.6.0` ranges. In 1.3.0,
 * `generateRegistry().run` only subscribes to `routesScanning` and
 * `routesScanned`, and the scanned callback calls `devServer.ui.logger.info`.
 */
export async function generateTuyauRegistry(
  app: {
    appRoot: URL
    makePath: (...paths: string[]) => string
  },
  outputDir = app.makePath('.adonisjs/client/registry')
) {
  const { default: router } = await import('@adonisjs/core/services/router')
  const appRoot = fileURLToPath(app.appRoot)
  const defaultOutput = app.makePath('.adonisjs/client/registry')

  const listeners: {
    routesScanning: Array<(devServer: unknown, scanner: RoutesScanner) => void>
    routesScanned: Array<(devServer: unknown, scanner: RoutesScanner) => Promise<void>>
  } = { routesScanning: [], routesScanned: [] }

  const hooks = {
    add(
      name: 'routesScanning' | 'routesScanned',
      callback: (devServer: unknown, scanner: RoutesScanner) => unknown
    ) {
      listeners[name].push(callback as never)
    },
  }

  // generateRegistry's public type is the assembler hook union. At runtime
  // it is the object whose run() subscribes to routesScanning/routesScanned.
  const hook = generateRegistry({ output: outputDir }) as {
    run: (parent: unknown, assemblerHooks: unknown) => Promise<void>
  }
  await hook.run(undefined, hooks)

  const scanner = new RoutesScanner(appRoot, [])
  for (const callback of listeners.routesScanning) callback(undefined, scanner)

  // list:routes does the same: routes stay uncommitted until the HTTP server starts.
  router.commit()
  // A smoke test passes its own directory and must not rewrite files the
  // running Vite server is already serving.
  if (outputDir === defaultOutput) {
    await writeRouteTypes(app.makePath('.adonisjs/server/routes.d.ts'), router)
  }
  const routesByDomain = router.toJSON() as Record<string, unknown[]>
  for (const domain of Object.keys(routesByDomain)) {
    // Copy the fields the scanner reads so it cannot rename live routes.
    const routes = routesByDomain[domain].map((route) => {
      const item = route as {
        name?: string
        pattern: string
        domain: string
        methods: string[]
        handler?: { method?: string; importExpression?: string | null }
        tokens: unknown[]
      }
      return {
        name: item.name,
        pattern: item.pattern,
        domain: item.domain,
        methods: item.methods,
        handler: item.handler
          ? { method: item.handler.method, importExpression: item.handler.importExpression }
          : undefined,
        tokens: item.tokens,
      }
    })
    await scanner.scan(routes as never)
  }

  const devServer = { ui: { logger: { info() {} } } }
  for (const callback of listeners.routesScanned) await callback(devServer, scanner)

  return outputDir
}

/**
 * `redirect().toRoute(...)` is typed from this file. The dev server writes it;
 * a fresh `node ace build` never does, so tsc fails without it.
 */
async function writeRouteTypes(
  filePath: string,
  router: {
    generateTypes: (indentation?: number) => { routes: string; imports: string[]; types: string[] }
  }
) {
  const { routes, imports, types } = router.generateTypes(2)
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(
    filePath,
    [
      `import '@adonisjs/core/types/http'`,
      ...imports,
      '',
      ...types,
      '',
      'export type ScannedRoutes = {',
      routes,
      '}',
      `declare module '@adonisjs/core/types/http' {`,
      '  export interface RoutesList extends ScannedRoutes {}',
      '}',
      '',
    ].join('\n')
  )
}
