import { createElement } from 'react'
import {
  BooleanEntry,
  DatetimeEntry,
  FileEntry,
  HiddenEntry,
  OptionListEntry,
  RelationEntry,
  SelectEntry,
  TextEntry,
  TextareaEntry,
} from './entries/entries'
import { RepeaterEntry } from './entries/repeater_entry'
import { CheckboxField, ToggleField } from './fields/boolean_fields'
import { CheckboxListField } from './fields/checkbox_list_field'
import { DatetimeField } from './fields/datetime_field'
import { FileField } from './fields/file_field'
import { HiddenField } from './fields/hidden_field'
import { RadioField } from './fields/radio_field'
import { RelationSelectField } from './fields/relation_select_field'
import { RepeaterField } from './fields/repeater_field'
import { SelectField } from './fields/select_field'
import { DateField } from './fields/date_field'
import { NumberField } from './fields/number_field'
import { TextField } from './fields/text_field'
import { TextareaField } from './fields/textarea_field'
import { resolveEntry, resolveField } from './custom_registry'
import { SectionLayout } from './layouts/section_layout'
import { UnknownNode } from './unknown_node'
import type {
  CustomFieldNode,
  DisplayRegistry,
  FieldRegistry,
  FormSchema,
  LayoutRegistry,
  NodeResolverProps,
  SchemaNode,
} from './types'

/**
 * The whole client contract: one entry per field type, one per layout type.
 * Adding a field type = one server descriptor + one entry here.
 */
export const FIELD_REGISTRY: FieldRegistry = {
  text: TextField,
  number: NumberField,
  textarea: TextareaField,
  select: SelectField,
  date: DateField,
  datetime: DatetimeField,
  'relation-select': RelationSelectField,
  repeater: RepeaterField,
  file: FileField,
  checkbox: CheckboxField,
  toggle: ToggleField,
  radio: RadioField,
  'checkbox-list': CheckboxListField,
  hidden: HiddenField,
}

export const LAYOUT_REGISTRY: LayoutRegistry = {
  section: SectionLayout,
}

/** Read-only entries for the view page (infolist) — one per field type */
export const DISPLAY_REGISTRY: DisplayRegistry = {
  text: TextEntry,
  number: TextEntry,
  textarea: TextareaEntry,
  select: SelectEntry,
  date: TextEntry,
  datetime: DatetimeEntry,
  'relation-select': RelationEntry,
  file: FileEntry,
  repeater: RepeaterEntry,
  checkbox: BooleanEntry,
  toggle: BooleanEntry,
  radio: SelectEntry,
  'checkbox-list': OptionListEntry,
  hidden: HiddenEntry,
}

function CustomNode({
  node,
  values,
  errors,
  disabled,
  display,
  onChange,
}: NodeResolverProps & { node: CustomFieldNode }) {
  if (node.visible === false) return null
  const shared = {
    label: node.label,
    name: node.key,
    value: values[node.key],
    props: node.props,
  }
  if (display) {
    const entry = resolveEntry(node.component)
    if (!entry) return <UnknownNode type={node.component} />
    return createElement(entry, shared)
  }
  const field = resolveField(node.component)
  if (!field) return <UnknownNode type={node.component} />
  return createElement(field, {
    ...shared,
    error: errors[node.key],
    disabled,
    onChange: (value: unknown) => onChange(node.key, value),
  })
}

export function NodeResolver({
  node,
  values,
  errors,
  disabled,
  display,
  onChange,
}: NodeResolverProps) {
  if ('children' in node) {
    const Layout = LAYOUT_REGISTRY[node.type]
    if (!Layout) return <UnknownNode type={node.type} />

    return (
      <Layout node={node}>
        {node.children.map((child) => (
          <NodeResolver
            key={child.key}
            node={child}
            values={values}
            errors={errors}
            disabled={disabled}
            display={display}
            onChange={onChange}
          />
        ))}
      </Layout>
    )
  }

  if (node.visible === false) return null

  if (node.type === 'custom') {
    return (
      <CustomNode
        node={node}
        values={values}
        errors={errors}
        disabled={disabled}
        display={display}
        onChange={onChange}
      />
    )
  }

  if (display) {
    const Entry = DISPLAY_REGISTRY[node.type]
    if (!Entry) return <UnknownNode type={node.type} />
    return <Entry node={node} value={values[node.key]} />
  }

  const Field = FIELD_REGISTRY[node.type]
  if (!Field) return <UnknownNode type={node.type} />

  return (
    <Field
      node={node}
      value={values[node.key]}
      error={errors[node.key]}
      errors={errors}
      disabled={disabled}
      onChange={(value) => onChange(node.key, value)}
    />
  )
}

/** Initial form state: every field's server-serialized value, keyed by field key. */
export function collectValues(schema: FormSchema): Record<string, unknown> {
  const values: Record<string, unknown> = {}

  function walk(nodes: SchemaNode[]) {
    for (const node of nodes) {
      if ('children' in node) {
        walk(node.children)
      } else {
        values[node.key] = node.value
      }
    }
  }

  walk(schema.layout)
  return values
}
