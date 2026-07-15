import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select.tsx'
import type { FieldProps, SelectNode } from '../types.ts'
import { FieldShell } from './field_shell.tsx'

export function SelectField({ node, value, error, onChange }: FieldProps) {
  const options = (node as SelectNode).options ?? []

  return (
    <FieldShell node={node} error={error}>
      <Select
        value={value === null || value === undefined ? '' : String(value)}
        onValueChange={(next) => onChange(next)}
      >
        <SelectTrigger id={node.key} className="w-full" aria-invalid={error ? true : undefined}>
          <SelectValue placeholder="Select…" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={String(option.value)} value={String(option.value)}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  )
}
