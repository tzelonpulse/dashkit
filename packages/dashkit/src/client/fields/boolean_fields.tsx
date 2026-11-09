import type { CSSProperties } from 'react'
import { booleanStateLabel } from '#shared/column_format'
import { Checkbox } from '../ui/checkbox.js'
import { Label } from '../ui/label.js'
import { Switch } from '../ui/switch.js'
import type { CheckboxNode, FieldNode, FieldProps, ToggleNode } from '../types.js'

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

function triLabels(node: CheckboxNode | ToggleNode) {
  return {
    true: booleanStateLabel(true, node),
    false: booleanStateLabel(false, node),
    null: booleanStateLabel(null, node),
  }
}

/** Yes, no, or unknown. The empty option submits null, not false. */
function TriStateField({ node, value, error, disabled, onChange }: FieldProps) {
  const labels = triLabels(node as CheckboxNode)
  const current = value === true ? 'true' : value === false ? 'false' : ''

  return (
    <div className="flex flex-col gap-1" style={spanStyle(node)}>
      <Label htmlFor={node.key}>
        {node.label}
        {node.validation?.required && <span className="text-destructive">*</span>}
      </Label>
      <select
        id={node.key}
        aria-label={node.label}
        className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
        value={current}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          const next = event.target.value
          onChange(next === 'true' ? true : next === 'false' ? false : null)
        }}
      >
        <option value="">{labels.null}</option>
        <option value="true">{labels.true}</option>
        <option value="false">{labels.false}</option>
      </select>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export function CheckboxField(props: FieldProps) {
  if ((props.node as CheckboxNode).nullable) return <TriStateField {...props} />
  return <BooleanRow {...props} control="checkbox" />
}

export function ToggleField(props: FieldProps) {
  if ((props.node as ToggleNode).nullable) return <TriStateField {...props} />
  return <BooleanRow {...props} control="switch" />
}
