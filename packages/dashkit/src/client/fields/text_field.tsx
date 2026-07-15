import { Input } from '../ui/input'
import type { FieldProps } from '../types'
import { FieldShell } from './field_shell'

export function TextField({ node, value, error, disabled, onChange }: FieldProps) {
  return (
    <FieldShell node={node} error={error}>
      <Input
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
