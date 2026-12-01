import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const augment = `import type { CustomFieldProps } from '@tzelonpulse/dashkit/types'

declare module '@tzelonpulse/dashkit/types' {
  interface CustomFields {
    color: { swatches: readonly string[] }
  }
}

export const sample: CustomFieldProps<'color'> = {
  label: 'Color',
  name: 'brandColor',
  value: '#fff',
  props: { swatches: ['#fff'] },
  onChange: () => {},
}

export const bad: CustomFieldProps<'color'> = {
  label: 'Color',
  name: 'brandColor',
  value: '#fff',
  // ${'@'}ts-expect-error swatches are strings
  props: { swatches: [1] },
  onChange: () => {},
}
`

export function writeTypeProbe(app) {
  writeFileSync(
    join(app, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          jsx: 'react-jsx',
        },
        files: ['augment.ts'],
      },
      null,
      2
    )
  )
  writeFileSync(join(app, 'augment.ts'), augment)
}
