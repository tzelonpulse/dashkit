import type { BaseCommand } from '@adonisjs/core/ace'
import string from '@adonisjs/core/helpers/string'
import { writeNewFile } from './write_stub.ts'

type Kind = 'field' | 'column' | 'entry'

const PROPS = {
  field: 'CustomFieldProps',
  column: 'CustomCellProps',
  entry: 'CustomEntryProps',
} as const

const BAG = {
  field: 'CustomFields',
  column: 'CustomColumns',
  entry: 'CustomEntries',
} as const

const REGISTER = {
  field: 'fields',
  column: 'columns',
  entry: 'entries',
} as const

function stubBody(kind: Kind): string {
  if (kind === 'field') {
    return `  return (
    <input
      value={value == null ? '' : String(value)}
      onChange={(event) => onChange(event.target.value)}
    />
  )`
  }
  return `  return <span>{value == null ? '' : String(value)}</span>`
}

function stubSource(kind: Kind, component: string, exportName: string): string {
  const props = kind === 'field' ? '{ value, onChange }' : '{ value }'
  return `import type { ${PROPS[kind]} } from '@tzelonpulse/dashkit/types'

export function ${exportName}(${props}: ${PROPS[kind]}<'${component}'>) {
${stubBody(kind)}
}

/*
declare module '@tzelonpulse/dashkit/types' {
  interface ${BAG[kind]} {
    '${component}': {}
  }
}
*/
`
}

export async function scaffoldComponent(
  command: BaseCommand,
  kind: Kind,
  name: string
): Promise<void> {
  const entity = string.pascalCase(name)
  const component = string.dashCase(entity)
  const file = string.snakeCase(entity)
  const suffix = kind === 'column' ? 'column' : kind
  const exportName = `${entity}${kind === 'field' ? 'Field' : kind === 'column' ? 'Column' : 'Entry'}`
  const directory = kind === 'entry' ? 'entries' : `${kind}s`
  const relativePath = `inertia/dashkit/${directory}/${file}_${suffix}.tsx`
  const wrote = await writeNewFile(command, relativePath, stubSource(kind, component, exportName))
  if (!wrote) return
  command.logger.info(
    `register it in inertia/app.tsx before createInertiaApp: registerDashkit({ ${REGISTER[kind]}: { '${component}': ${exportName} } })`
  )
}
