import { Link, router, useForm } from '@inertiajs/react'
import { ActionBar } from '../actions/action_bar'
import { AdminShell } from '../admin_shell'
import { Button } from '../ui/button'
import { NodeResolver, collectValues } from '../resolver'
import { humanizeTitle } from '../title'
import type { FormSchema, NavSchema } from '../types'

interface ResourceFormPageProps {
  schema: FormSchema
  nav?: NavSchema
}

/**
 * Schema values are JSON-serializable by contract (FormSchema invariant 2),
 * but arrive typed `unknown` — hence the cast for useForm's FormDataType.
 */
type FormValues = Record<string, any>

function PageHeader({ schema }: { schema: FormSchema }) {
  const editUrl = schema.meta.submit.url + '/edit'

  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold">
        {humanizeTitle(schema.operation, schema.resource, schema.record?.id)}
      </h1>
      <div className="flex items-center gap-2">
        {schema.operation === 'view' && schema.meta.abilities.update && (
          <Button variant="outline" size="sm" asChild>
            <Link href={editUrl}>Edit</Link>
          </Button>
        )}
        <ActionBar actions={schema.meta.actions} recordId={schema.record?.id ?? null} />
      </div>
    </div>
  )
}

/** The view operation renders read-only entries (infolist), not dead inputs. */
function ResourceInfolist({ schema, nav }: ResourceFormPageProps) {
  const values = collectValues(schema)

  return (
    <AdminShell nav={nav}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <PageHeader schema={schema} />
        <div className="flex flex-col gap-6">
          {schema.layout.map((node) => (
            <NodeResolver
              key={node.key}
              node={node}
              values={values}
              errors={{}}
              display
              onChange={() => {}}
            />
          ))}
        </div>
      </div>
    </AdminShell>
  )
}

function ResourceEditForm({ schema, nav }: ResourceFormPageProps) {
  const form = useForm<FormValues>(collectValues(schema) as FormValues)

  function handleChange(key: string, value: unknown) {
    form.setData(key, value)

    if (schema.meta.reloadOn.includes(key)) {
      // Server recomputes visibility/options against the current form state;
      // only the schema prop is swapped — local values live in form state.
      // (v3 reload preserves scroll and state by definition.)
      router.reload({
        only: ['schema'],
        data: { ...form.data, [key]: value },
      })
    }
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
    <AdminShell nav={nav}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <PageHeader schema={schema} />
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
    </AdminShell>
  )
}

/** One generic page for every resource — no per-resource React. */
export default function ResourceFormPage({ schema, nav }: ResourceFormPageProps) {
  if (schema.operation === 'view') {
    return <ResourceInfolist schema={schema} nav={nav} />
  }
  return <ResourceEditForm schema={schema} nav={nav} />
}
