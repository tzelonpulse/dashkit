import type { Operation } from './types.ts'

const OPERATION_LABELS: Record<Operation, string> = {
  create: 'Create',
  edit: 'Edit',
  view: 'View',
}

export function humanizeTitle(
  operation: Operation,
  resource: string,
  recordId?: string | number
): string {
  const name = resource.charAt(0).toUpperCase() + resource.slice(1)
  const id = recordId === undefined ? '' : ` #${recordId}`
  return `${OPERATION_LABELS[operation]} ${name}${id}`
}
