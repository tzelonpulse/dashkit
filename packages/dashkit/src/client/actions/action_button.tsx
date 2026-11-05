import { router, useHttp } from '@inertiajs/react'
import { useState } from 'react'
import { toast } from 'sonner'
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
} from '../ui/alert-dialog'
import { Button } from '../ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog'
import { NodeResolver } from '../resolver'
import type { ActionSpec, SchemaNode } from '../types'

interface ActionButtonProps {
  action: ActionSpec
  recordId?: string | number | null
  /** for bulk actions — POSTs { recordIds } instead of { recordId } */
  recordIds?: Array<string | number>
  /**
   * Where the button is. The prebuilt delete redirects from a record page
   * and refreshes a table, including an embedded relation table.
   */
  context: 'record' | 'table'
  /** called after a successful run (e.g. clear the table selection) */
  onDone?: () => void
  /** Table refresh. Embedded tables reload only themselves. */
  onRefresh?: () => void | Promise<void>
  /** 403 on a row action — the table permissions are stale */
  onForbidden?: () => void | Promise<void>
  /** Policy denial message. The button stays focusable and does not run. */
  disabledReason?: string
}

function actionBody({ action, recordId, recordIds, context }: ActionButtonProps): Record<string, any> {
  return action.bulk ? { recordIds, context } : { recordId, context }
}

interface ActionResultPayload {
  refresh?: boolean
  redirect?: string
  download?: string
  toast?: { type: 'success' | 'info' | 'error'; message: string }
  /** bulk: records skipped by per-record authorization */
  skipped?: number
}

function applyActionResult(
  result: ActionResultPayload | null,
  onRefresh?: () => void | Promise<void>
) {
  if (!result) return

  function showToast() {
    // The skip notice is raised first so the action's own toast is the
    // front of the sonner stack. A prebuilt delete already names the
    // skipped count; the info line stays for actions that do not.
    if (result?.skipped) toast.info(`${result.skipped} record(s) skipped (not authorized)`)
    if (result?.toast) toast[result.toast.type](result.toast.message)
  }

  if (result.download) window.location.href = result.download

  if (result.redirect) {
    // Fire the toast only after the visit settles — layouts commonly dismiss
    // toasts on URL change, which would eat a toast shown before navigating.
    router.visit(result.redirect, { onFinish: () => setTimeout(showToast, 0) })
  } else {
    showToast()
    if (result.refresh) {
      if (onRefresh) void onRefresh()
      else router.reload()
    }
  }
}

function collectFormValues(nodes: SchemaNode[]): Record<string, any> {
  const values: Record<string, any> = {}
  for (const node of nodes) {
    if ('children' in node) Object.assign(values, collectFormValues(node.children))
    else values[node.key] = node.value
  }
  return values
}

/** Adonis/Vine 422 payload → { field: message } */
function mapValidationErrors(error: unknown): Record<string, string> | null {
  const payload = (error as { response?: { status?: number; data?: any } })?.response
  if (payload?.status !== 422) return null
  const entries = payload.data?.errors
  if (!Array.isArray(entries)) return {}
  return Object.fromEntries(entries.map((entry: any) => [entry.field, entry.message]))
}

function variantFor(action: ActionSpec) {
  return action.color === 'danger' ? ('destructive' as const) : ('outline' as const)
}

/**
 * Inertia's HttpResponseError carries `response.data` as a JSON string.
 * A 403 on a row action reloads the table first, then toasts, so a host
 * that dismisses toasts while swapping props does not eat the message.
 */
function readActionError(error: unknown): { status?: number; message: string } {
  const response = (error as { response?: { status?: number; data?: unknown } }).response
  let body: unknown = response?.data
  if (typeof body === 'string' && body !== '') {
    try {
      body = JSON.parse(body)
    } catch {
      body = undefined
    }
  }
  const message =
    body &&
    typeof body === 'object' &&
    'message' in body &&
    typeof (body as { message: unknown }).message === 'string'
      ? (body as { message: string }).message
      : 'Action failed'
  return { status: response?.status, message }
}

/** Non-422 failures (403 authorization, 500s) surface as an error toast */
function toastRequestError(error: unknown, onForbidden?: () => void | Promise<void>) {
  const { status, message } = readActionError(error)
  if (status === 403 && onForbidden) {
    void Promise.resolve(onForbidden()).then(() => toast.error(message))
    return
  }
  toast.error(message)
}

/** Confirm and plain actions post the same body and read the result the same way. */
function usePlainRun(props: ActionButtonProps) {
  const http = useHttp<Record<string, any>, ActionResultPayload>(actionBody(props))

  async function run() {
    try {
      const result = await http.post(props.action.url)
      props.onDone?.()
      applyActionResult(result, props.onRefresh)
    } catch (error) {
      toastRequestError(error, props.onForbidden)
    }
  }

  return { http, run }
}

function ConfirmActionButton(props: ActionButtonProps) {
  const { action } = props
  const { http, run } = usePlainRun(props)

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
            disabled={http.processing}
            onClick={() => {
              void run()
            }}
          >
            {action.confirm?.submit ?? action.label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function FormActionButton(props: ActionButtonProps) {
  const { action } = props
  const [open, setOpen] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const form = action.form ?? []
  const http = useHttp<Record<string, any>, ActionResultPayload>({
    ...actionBody(props),
    ...collectFormValues(form),
  })

  async function run() {
    setErrors({})
    try {
      const result = await http.post(action.url)
      setOpen(false)
      props.onDone?.()
      applyActionResult(result, props.onRefresh)
    } catch (error) {
      const mapped = mapValidationErrors(error)
      if (mapped) setErrors(mapped)
      else toastRequestError(error, props.onForbidden)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variantFor(action)} size="sm">
          {action.label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{action.label}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {form.map((node) => (
            <NodeResolver
              key={node.key}
              node={node}
              values={http.data}
              errors={errors}
              onChange={(key, value) => http.setData(key, value)}
            />
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={http.processing}
            onClick={() => {
              void run()
            }}
          >
            {action.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PlainActionButton(props: ActionButtonProps) {
  const { action } = props
  const { http, run } = usePlainRun(props)

  return (
    <Button
      variant={variantFor(action)}
      size="sm"
      disabled={http.processing}
      onClick={() => {
        void run()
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
