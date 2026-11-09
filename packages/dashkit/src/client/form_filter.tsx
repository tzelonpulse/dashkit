import { useRef, useState } from 'react'
import { NodeResolver } from './resolver.js'
import { Button } from './ui/button.js'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.js'
import type { FieldNode, FilterSpec, FilterValue, TableSchema } from './types.js'

type FormSpec = Extract<FilterSpec, { type: 'form' | 'dateRange' }>

/**
 * Form-filter fields use the same resolver as resource forms. Text and
 * number commit on blur or Enter. Other fields commit on change. The URL
 * is the only stored state: local draft text is keyed by the echoed value,
 * so a visit remounts the fields from the server.
 */
export function FilterFormControl({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: FormSpec
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const echoed = table.filters[spec.key]
  return (
    <FilterFormFields
      key={JSON.stringify(echoed ?? null)}
      spec={spec}
      echoed={isRecord(echoed) ? echoed : {}}
      apply={apply}
    />
  )
}

function FilterFormFields({
  spec,
  echoed,
  apply,
}: {
  spec: FormSpec
  echoed: Record<string, string | number | boolean | null>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() => textDraft(spec, echoed))
  // A second field can commit before the first visit returns. The ref keeps
  // that first edit instead of spreading the stale echo.
  const pending = useRef<Record<string, string | number | boolean | null>>({ ...echoed })

  function commit(patch: Record<string, string | null>) {
    const next = { ...pending.current }
    for (const [key, value] of Object.entries(patch)) {
      next[key] = value === null ? '' : value
    }
    pending.current = next
    apply({ [spec.key]: next })
  }

  function onChange(key: string, value: unknown) {
    const field = spec.fields.find((item) => item.key === key)
    if (field?.type === 'text' || field?.type === 'number') {
      setDraft((current) => ({ ...current, [key]: value === null || value === undefined ? '' : String(value) }))
      return
    }
    if (value === null || value === undefined || value === '') commit({ [key]: null })
    else if (typeof value === 'boolean') commit({ [key]: value ? 'true' : 'false' })
    else commit({ [key]: String(value) })
  }

  function commitText(target: EventTarget | null) {
    if (!(target instanceof HTMLInputElement)) return
    if (target.type !== 'text' && target.type !== 'number') return
    const key = target.id
    if (!spec.fields.some((item) => item.key === key)) return
    commit({ [key]: draft[key] ?? '' })
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="min-w-32">
          <span className="text-muted-foreground">{spec.label}:</span>
          <span>{summary(spec, echoed)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex w-64 flex-col gap-3"
        onBlur={(event) => commitText(event.target)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          commitText(event.target)
        }}
      >
        {spec.fields.map((field) => (
          <NodeResolver
            key={field.key}
            node={field}
            values={displayValues(spec, echoed, draft)}
            errors={{}}
            onChange={onChange}
          />
        ))}
      </PopoverContent>
    </Popover>
  )
}

function textDraft(
  spec: FormSpec,
  echoed: Record<string, string | number | boolean | null>
): Record<string, string> {
  const draft: Record<string, string> = {}
  for (const field of spec.fields) {
    if (field.type !== 'text' && field.type !== 'number') continue
    const value = echoed[field.key]
    draft[field.key] = value === undefined || value === null || value === '' ? '' : String(value)
  }
  return draft
}

function displayValues(
  spec: FormSpec,
  echoed: Record<string, string | number | boolean | null>,
  draft: Record<string, string>
): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const field of spec.fields) {
    if (field.type === 'text' || field.type === 'number') {
      values[field.key] = draft[field.key] ?? ''
      continue
    }
    values[field.key] = displayValue(field, echoed[field.key])
  }
  return values
}

function displayValue(field: FieldNode, value: string | number | boolean | null | undefined): unknown {
  if (value === undefined || value === null || value === '') return null
  if (field.type === 'checkbox') return value === true || value === 'true'
  return value
}

function summary(spec: FormSpec, echoed: Record<string, string | number | boolean | null>): string {
  const parts = spec.fields.flatMap((field) => {
    const value = echoed[field.key]
    if (value === undefined || value === null || value === '' || value === false) return []
    if (value === true) return [field.label]
    return [String(value)]
  })
  return parts.length > 0 ? parts.join(', ') : 'All'
}

function isRecord(
  value: FilterValue | undefined
): value is Record<string, string | number | boolean | null> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
