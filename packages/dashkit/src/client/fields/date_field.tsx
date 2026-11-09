import { Input } from '../ui/input.js'
import type { DateNode, FieldProps } from '../types.js'
import { FieldShell } from './field_shell.js'

function toInputValue(value: unknown, time: boolean): string {
  if (typeof value !== 'string' || value === '') return ''
  return time ? value.slice(0, 16) : value.slice(0, 10)
}

export function DateField({ node, value, error, disabled, onChange }: FieldProps) {
  const dateNode = node as DateNode
  const time = dateNode.time === true
  return (
    <FieldShell node={node} error={error}>
      <Input
        id={node.key}
        type={time ? 'datetime-local' : 'date'}
        value={toInputValue(value, time)}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
      />
    </FieldShell>
  )
}
