import { Link, router, useForm } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { ActionBar } from '../actions/action_bar.js'
import { AdminShell } from '../admin_shell.js'
import { ActiveTabsContext, useTabsState } from '../layouts/active_tabs.js'
import { RelationManagers } from '../relation_managers.js'
import { Button } from '../ui/button.js'
import { cn } from '../lib/utils.js'
import { collectValues } from '../collect_values.js'
import { NodeResolver } from '../resolver.js'
import { humanizeTitle } from '../title.js'
import type { FormSchema, NavSchema, RelationSchema } from '../types.js'

interface ResourceFormPageProps {
  schema: FormSchema
  relations?: RelationSchema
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
        <ActionBar
          actions={schema.meta.actions}
          disabledActions={schema.meta.disabledActions}
          recordId={schema.record?.id ?? null}
          context="record"
        />
      </div>
    </div>
  )
}

function FormFrame({
  schema,
  nav,
  relations,
  children,
}: ResourceFormPageProps & { children: ReactNode }) {
  return (
    <AdminShell nav={nav}>
      <div
        className={cn(
          'mx-auto flex w-full flex-col gap-6 p-6',
          relations ? 'max-w-5xl' : 'max-w-3xl'
        )}
      >
        {schema.meta.back && (
          <Link href={schema.meta.back.url} className="text-sm text-muted-foreground hover:underline">
            {schema.meta.back.label}
          </Link>
        )}
        {children}
        {relations && <RelationManagers relations={relations} />}
      </div>
    </AdminShell>
  )
}

/** The view operation renders read-only entries (infolist), not dead inputs. */
function ResourceInfolist({ schema, nav, relations }: ResourceFormPageProps) {
  const values = collectValues(schema)
  const tabs = useTabsState(schema.layout)

  return (
    <FormFrame schema={schema} nav={nav} relations={relations}>
      <PageHeader schema={schema} />
      <ActiveTabsContext.Provider value={tabs}>
        <div data-slot="infolist" className="flex flex-col gap-6">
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
      </ActiveTabsContext.Provider>
    </FormFrame>
  )
}

function ResourceEditForm({ schema, nav, relations }: ResourceFormPageProps) {
  const form = useForm<FormValues>(collectValues(schema) as FormValues)
  const tabs = useTabsState(schema.layout)

  function handleChange(key: string, value: unknown) {
    form.setData(key, value)

    if (schema.meta.reloadOn.includes(key)) {
      // Server recomputes visibility/options against the current form state;
      // only the schema prop is swapped — local values live in form state.
      // Keep ?relation= so the active manager survives the reload.
      const relation = new URLSearchParams(window.location.search).get('relation')
      router.reload({
        only: ['schema'],
        data: { ...form.data, [key]: value, ...(relation ? { relation } : {}) },
      })
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const options = {
      onError(errors: Record<string, string>) {
        tabs.onErrors(errors)
      },
    }
    if (schema.meta.submit.method === 'post') {
      form.post(schema.meta.submit.url, options)
    } else {
      form.put(schema.meta.submit.url, options)
    }
  }

  return (
    <FormFrame schema={schema} nav={nav} relations={relations}>
      <PageHeader schema={schema} />
      <ActiveTabsContext.Provider value={tabs}>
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
      </ActiveTabsContext.Provider>
    </FormFrame>
  )
}

/**
 * One generic page for every resource.
 * The key is the submit URL, so saving a comment and returning to the post
 * remounts with the post's values. A reactive reload keeps that URL, and
 * the edits in progress stay.
 */
export default function ResourceFormPage({ schema, nav, relations }: ResourceFormPageProps) {
  if (schema.operation === 'view') {
    return (
      <ResourceInfolist
        key={`${schema.resource}:view:${schema.record?.id ?? ''}`}
        schema={schema}
        nav={nav}
        relations={relations}
      />
    )
  }
  return (
    <ResourceEditForm
      key={`${schema.operation}:${schema.meta.submit.url}`}
      schema={schema}
      nav={nav}
      relations={relations}
    />
  )
}
