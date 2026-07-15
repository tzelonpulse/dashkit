import { Textarea } from '../ui/textarea'
import type { FieldProps } from '../types'
import { FieldShell } from './field_shell'

export function TextareaField({ node, value, error, disabled, onChange }: FieldProps) {
  return (
    <FieldShell node={node} error={error}>
      <Textarea
        id={node.key}
        value={(value as string | null) ?? ''}
        maxLength={node.validation?.maxLength}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldShell>
  )
}
