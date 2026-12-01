export function initialOpenForm() {
    return { openId: 0, recordId: null };
}
export function beginOpen(current, recordId) {
    const openId = current.openId + 1;
    return { session: { openId, recordId }, openId };
}
export function closeOpen(session) {
    return { openId: session.openId + 1, recordId: null };
}
/** True only for the open that is still on screen. */
export function isCurrentOpen(openId, session) {
    return openId === session.openId;
}
