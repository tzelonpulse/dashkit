/** One modal open. A later open or a close bumps `openId` so a late body is dropped. */
export interface OpenForm {
  openId: number
  recordId: string | number | null
}

export function initialOpenForm(): OpenForm {
  return { openId: 0, recordId: null }
}

export function beginOpen(
  current: OpenForm,
  recordId: string | number | null
): { session: OpenForm; openId: number } {
  const openId = current.openId + 1
  return { session: { openId, recordId }, openId }
}

export function closeOpen(session: OpenForm): OpenForm {
  return { openId: session.openId + 1, recordId: null }
}

/** True only for the open that is still on screen. */
export function isCurrentOpen(openId: number, session: OpenForm): boolean {
  return openId === session.openId
}
