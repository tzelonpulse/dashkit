import { Label } from '../ui/label'
import { RadioGroup, RadioGroupItem } from '../ui/radio-group'
import type { FieldProps, RadioNode } from '../types'
import { FieldShell } from './field_shell'

export function RadioField({ node, value, error, disabled, onChange }: FieldProps) {
  const options = (node as RadioNode).options ?? []

  return (
    <FieldShell node={node} error={error}>
      <RadioGroup
        value={value === null || value === undefined ? undefined : String(value)}
        disabled={disabled}
        onValueChange={(next) => onChange(next)}
      >
        {options.map((option) => (
          <div key={String(option.value)} className="flex items-center gap-2">
            <RadioGroupItem id={`${node.key}-${option.value}`} value={String(option.value)} />
            <Label htmlFor={`${node.key}-${option.value}`} className="font-normal">
              {option.label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </FieldShell>
  )
}
