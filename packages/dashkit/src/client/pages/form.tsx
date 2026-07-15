import { useForm } from '@inertiajs/react'
import { Button } from '../ui/button.tsx'
import { NodeResolver, collectValues } from '../resolver.tsx'
import { humanizeTitle } from '../title.ts'
import type { FormSchema } from '../types.ts'

interface ResourceFormPageProps {
  schema: FormSchema
}

/**
 * Schema values are JSON-serializable by contract (FormSchema invariant 2),
 * but arrive typed `unknown` — hence the cast for useForm's FormDataType.
 */
type FormValues = Record<string, any>

/** One generic page for every resource — no per-resource React. */
export default function ResourceFormPage({ schema }: ResourceFormPageProps) {
  const form = useForm<FormValues>(collectValues(schema) as FormValues)

  function handleChange(key: string, value: unknown) {
    form.setData(key, value)
    // Reactive round-trip (schema.meta.reloadOn) lands in the next milestone.
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (schema.meta.submit.method === 'post') {
      form.post(schema.meta.submit.url)
    } else {
      form.put(schema.meta.submit.url)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">
        {humanizeTitle(schema.operation, schema.resource, schema.record?.id)}
      </h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {schema.layout.map((node) => (
          <NodeResolver
            key={node.key}
            node={node}
            values={form.data}
            errors={form.errors as Record<string, string | undefined>}
            onChange={handleChange}
          />
        ))}
        <div className="flex justify-end">
          <Button type="submit" disabled={form.processing || !schema.meta.abilities.update}>
            Save
          </Button>
        </div>
      </form>
    </div>
  )
}
