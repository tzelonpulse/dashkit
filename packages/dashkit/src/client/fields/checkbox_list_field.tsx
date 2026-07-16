import { Checkbox } from '../ui/checkbox'
import { Label } from '../ui/label'
import type { CheckboxListNode, FieldProps, OptionSpec } from '../types'
import { FieldShell } from './field_shell'

export function CheckboxListField({ node, value, error, disabled, onChange }: FieldProps) {
  const options = (node as CheckboxListNode).options ?? []
  const selected = Array.isArray(value) ? (value as Array<OptionSpec['value']>) : []

  function toggle(optionValue: OptionSpec['value'], checked: boolean) {
    onChange(
      checked
        ? [...selected, optionValue]
        : selected.filter((candidate) => String(candidate) !== String(optionValue))
    )
  }

  return (
    <FieldShell node={node} error={error}>
      <div className="flex flex-col gap-2">
        {options.map((option) => (
          <div key={String(option.value)} className="flex items-center gap-2">
            <Checkbox
              id={`${node.key}-${option.value}`}
              checked={selected.some((candidate) => String(candidate) === String(option.value))}
              disabled={disabled}
              onCheckedChange={(checked) => toggle(option.value, checked === true)}
            />
            <Label htmlFor={`${node.key}-${option.value}`} className="font-normal">
              {option.label}
            </Label>
          </div>
        ))}
      </div>
    </FieldShell>
  )
}
