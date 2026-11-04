import { Input } from '../ui/input'
import type { FieldProps } from '../types'
import { FieldShell } from './field_shell'

export function NumberField({ node, value, error, disabled, onChange }: FieldProps) {
  return (
    <FieldShell node={node} error={error}>
      <Input
        id={node.key}
        type="number"
        value={value === null || value === undefined ? '' : String(value)}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldShell>
  )
}
