import { Input } from '../ui/input'
import type { FieldProps } from '../types'
import { FieldShell } from './field_shell'

/**
 * ISO-ish string → the "YYYY-MM-DDTHH:mm" shape datetime-local expects.
 * Swappable for a Popover+Calendar renderer later — the registry makes that
 * a one-file change.
 */
function toInputValue(value: unknown): string {
  if (typeof value !== 'string' || value === '') return ''
  return value.slice(0, 16)
}

export function DatetimeField({ node, value, error, disabled, onChange }: FieldProps) {
  return (
    <FieldShell node={node} error={error}>
      <Input
        id={node.key}
        type="datetime-local"
        value={toInputValue(value)}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
      />
    </FieldShell>
  )
}
