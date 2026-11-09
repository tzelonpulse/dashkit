import { router, useForm, useHttp } from '@inertiajs/react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { beginOpen, closeOpen, initialOpenForm, isCurrentOpen, type OpenForm } from './lazy_form.js'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../ui/alert-dialog.js'
import { Button } from '../ui/button.js'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.js'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog.js'
import { NodeResolver } from '../resolver.js'
import type { ActionSpec, SchemaNode } from '../types.js'

interface ActionButtonProps {
  action: ActionSpec
  recordId?: string | number | null
  /** for bulk actions — POSTs { recordIds } instead of { recordId } */
  recordIds?: Array<string | number>
  /**
   * Where the button is. A record-page delete redirects to the index.
   * Every other action redirects back to the page that posted.
   */
  context: 'record' | 'table'
  /** called after a successful run (e.g. clear the table selection) */
  onDone?: () => void
  /** Table refresh after the redirect. Embedded tables reload only themselves. */
  onRefresh?: () => void | Promise<void>
  /** 403 or 404 while loading a lazy form — the table permissions are stale */
  onForbidden?: () => void | Promise<void>
  /** Policy denial message. The button stays focusable and does not run. */
  disabledReason?: string
}

function actionData(props: ActionButtonProps): Record<string, any> {
  return props.action.bulk
    ? { recordIds: props.recordIds, context: props.context }
    : { recordId: props.recordId, context: props.context }
}

/**
 * Tables pass `onRefresh` and only need the toast and field errors; the
 * table reloads itself. A record page has no refresh callback, so the
 * visit replaces the page. `preserveState: 'errors'` keeps a modal open
 * when Vine flashed field errors and remounts the page on success, because
 * `router.post` would otherwise keep the old form values.
 */
function actionVisit(
  props: Pick<ActionButtonProps, 'onDone' | 'onRefresh'>,
  hooks?: { beforeSuccess?: () => void; onFinish?: () => void }
) {
  return {
    preserveScroll: true,
    ...(props.onRefresh
      ? { only: ['errors', 'flash'], preserveState: true }
      : { preserveState: 'errors' as const }),
    onSuccess: () => {
      hooks?.beforeSuccess?.()
      props.onDone?.()
      if (props.onRefresh) void props.onRefresh()
    },
    onFinish: hooks?.onFinish,
  }
}

function postAction(props: ActionButtonProps, onFinish?: () => void) {
  router.post(props.action.url, actionData(props), actionVisit(props, { onFinish }))
}

function collectFormValues(nodes: SchemaNode[]): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const node of nodes) {
    if ('children' in node) Object.assign(values, collectFormValues(node.children))
    else values[node.key] = node.value
  }
  return values
}

function variantFor(action: ActionSpec) {
  return action.color === 'danger' ? ('destructive' as const) : ('outline' as const)
}

function statusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } }).response?.status
}

function ConfirmActionButton(props: ActionButtonProps) {
  const { action } = props
  const [posting, setPosting] = useState(false)

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variantFor(action)} size="sm">
          {action.label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{action.confirm?.heading}</AlertDialogTitle>
          {action.confirm?.body && (
            <AlertDialogDescription>{action.confirm.body}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={posting}
            onClick={() => {
              setPosting(true)
              postAction(props, () => setPosting(false))
            }}
          >
            {action.confirm?.submit ?? action.label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ActionModalForm({
  action,
  nodes,
  recordId,
  context,
  onClose,
  onDone,
  onRefresh,
}: {
  action: ActionSpec
  nodes: SchemaNode[]
  recordId?: string | number | null
  context: 'record' | 'table'
  onClose: () => void
  onDone?: () => void
  onRefresh?: () => void | Promise<void>
}) {
  const form = useForm<Record<string, any>>({
    ...collectFormValues(nodes),
    recordId,
    context,
  })

  return (
    <>
      <div className="flex flex-col gap-4">
        {nodes.map((node) => (
          <NodeResolver
            key={node.key}
            node={node}
            values={form.data}
            errors={form.errors as Record<string, string | undefined>}
            onChange={(key, value) => form.setData(key, value)}
          />
        ))}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={form.processing}
          onClick={() => {
            form.post(action.url, {
              ...actionVisit({ onDone, onRefresh }, { beforeSuccess: onClose }),
              errorBag: `action.${action.name}`,
            })
          }}
        >
          {action.label}
        </Button>
      </DialogFooter>
    </>
  )
}

function FormActionButton(props: ActionButtonProps) {
  const { action } = props
  const lazy = action.form === 'lazy'
  const eagerForm = Array.isArray(action.form) ? action.form : []
  const [open, setOpen] = useState(false)
  const [loadedForm, setLoadedForm] = useState<SchemaNode[] | null>(null)
  const [loading, setLoading] = useState(false)
  const sessionRef = useRef<OpenForm>(initialOpenForm())
  const http = useHttp<Record<string, any>>()
  const nodes = lazy ? loadedForm : eagerForm

  function close() {
    http.cancel()
    sessionRef.current = closeOpen(sessionRef.current)
    setLoadedForm(null)
    setLoading(false)
    setOpen(false)
  }

  function onOpenChange(next: boolean) {
    if (!next) {
      close()
      return
    }
    setOpen(true)
    if (!lazy) return

    http.cancel()
    const begun = beginOpen(sessionRef.current, props.recordId ?? null)
    sessionRef.current = begun.session
    setLoadedForm(null)
    setLoading(true)
    if (!action.formUrl) {
      setLoading(false)
      setOpen(false)
      toast.error('Action failed')
      return
    }
    const openId = begun.openId
    const recordId = begun.session.recordId
    const url = `${action.formUrl}?recordId=${encodeURIComponent(String(recordId ?? ''))}`
    void http
      .get(url)
      .then((body) => {
        if (!isCurrentOpen(openId, sessionRef.current)) return
        const payload = body as { form?: SchemaNode[] }
        setLoadedForm(payload.form ?? [])
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!isCurrentOpen(openId, sessionRef.current)) return
        setLoading(false)
        setOpen(false)
        const status = statusOf(error)
        if (status === 403 || status === 404) {
          toast.error(status === 404 ? 'Not found' : 'Not authorized')
          if (props.onForbidden) void props.onForbidden()
          return
        }
        toast.error('Action failed')
      })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={variantFor(action)} size="sm">
          {action.label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{action.label}</DialogTitle>
        </DialogHeader>
        {lazy && loading ? (
          <>
            <div className="flex flex-col gap-3" aria-busy="true">
              <span className="sr-only">Loading form</span>
              <div className="bg-muted h-4 w-24 animate-pulse rounded" />
              <div className="bg-muted h-9 animate-pulse rounded-md" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button disabled>{action.label}</Button>
            </DialogFooter>
          </>
        ) : (
          nodes && (
            <ActionModalForm
              key={String(props.recordId ?? '')}
              action={action}
              nodes={nodes}
              recordId={props.recordId}
              context={props.context}
              onClose={close}
              onDone={props.onDone}
              onRefresh={props.onRefresh}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  )
}

function PlainActionButton(props: ActionButtonProps) {
  const { action } = props
  const [posting, setPosting] = useState(false)

  return (
    <Button
      variant={variantFor(action)}
      size="sm"
      disabled={posting}
      onClick={() => {
        setPosting(true)
        postAction(props, () => setPosting(false))
      }}
    >
      {action.label}
    </Button>
  )
}

/**
 * A native `disabled` button gets no pointer or focus events, so the reason
 * would be unreachable. `aria-disabled` keeps it in tab order. Radix points
 * `aria-describedby` at the tooltip content while it is open. One provider
 * lives on the shell.
 */
function DeniedActionButton({ action, reason }: { action: ActionSpec; reason: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={variantFor(action)}
          size="sm"
          aria-disabled="true"
          className="opacity-50"
          onClick={(event) => {
            event.preventDefault()
          }}
        >
          {action.label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  )
}

export function ActionButton(props: ActionButtonProps) {
  if (props.disabledReason) {
    return <DeniedActionButton action={props.action} reason={props.disabledReason} />
  }
  if (props.action.form) return <FormActionButton {...props} />
  if (props.action.confirm) return <ConfirmActionButton {...props} />
  return <PlainActionButton {...props} />
}
