import { Textarea } from '../ui/textarea.tsx'
import type { FieldProps } from '../types.ts'
import { FieldShell } from './field_shell.tsx'

export function TextareaField({ node, value, error, onChange }: FieldProps) {
  return (
    <FieldShell node={node} error={error}>
      <Textarea
        id={node.key}
        value={(value as string | null) ?? ''}
        maxLength={node.validation?.maxLength}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldShell>
  )
}
