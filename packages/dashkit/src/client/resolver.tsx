import { DatetimeField } from './fields/datetime_field'
import { FileField } from './fields/file_field'
import { RelationSelectField } from './fields/relation_select_field'
import { RepeaterField } from './fields/repeater_field'
import { SelectField } from './fields/select_field'
import { TextField } from './fields/text_field'
import { TextareaField } from './fields/textarea_field'
import { SectionLayout } from './layouts/section_layout'
import type {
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
  textarea: TextareaField,
  select: SelectField,
  datetime: DatetimeField,
  'relation-select': RelationSelectField,
  repeater: RepeaterField,
  file: FileField,
}

export const LAYOUT_REGISTRY: LayoutRegistry = {
  section: SectionLayout,
}

interface UnknownNodeProps {
  type: string
}

function UnknownNode({ type }: UnknownNodeProps) {
  return (
    <p className="rounded-md border border-destructive p-2 text-sm text-destructive">
      Unknown node type: "{type}" — no renderer registered.
    </p>
  )
}

export function NodeResolver({ node, values, errors, disabled, onChange }: NodeResolverProps) {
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
            onChange={onChange}
          />
        ))}
      </Layout>
    )
  }

  if (node.visible === false) return null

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
