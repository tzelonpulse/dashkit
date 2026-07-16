import type { CSSProperties } from 'react'
import { Checkbox } from '../ui/checkbox'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import type { FieldNode, FieldProps } from '../types'

function spanStyle(node: FieldNode): CSSProperties | undefined {
  if (node.span === undefined) return undefined
  return { gridColumn: `span ${node.span} / span ${node.span}` }
}

interface BooleanRowProps extends FieldProps {
  control: 'checkbox' | 'switch'
}

/** Inline control + label row — the boolean-field convention */
function BooleanRow({ node, value, error, disabled, onChange, control }: BooleanRowProps) {
  const checked = Boolean(value)

  return (
    <div className="flex flex-col gap-1" style={spanStyle(node)}>
      <div className="flex items-center gap-2">
        {control === 'checkbox' ? (
          <Checkbox
            id={node.key}
            checked={checked}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            onCheckedChange={(next) => onChange(next === true)}
          />
        ) : (
          <Switch
            id={node.key}
            checked={checked}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            onCheckedChange={(next) => onChange(next)}
          />
        )}
        <Label htmlFor={node.key}>
          {node.label}
          {node.validation?.required && <span className="text-destructive">*</span>}
        </Label>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export function CheckboxField(props: FieldProps) {
  return <BooleanRow {...props} control="checkbox" />
}

export function ToggleField(props: FieldProps) {
  return <BooleanRow {...props} control="switch" />
}
