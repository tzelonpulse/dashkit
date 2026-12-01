/** One modal open. A later open or a close bumps `openId` so a late body is dropped. */
export interface OpenForm {
    openId: number;
    recordId: string | number | null;
}
export declare function initialOpenForm(): OpenForm;
export declare function beginOpen(current: OpenForm, recordId: string | number | null): {
    session: OpenForm;
    openId: number;
};
export declare function closeOpen(session: OpenForm): OpenForm;
/** True only for the open that is still on screen. */
export declare function isCurrentOpen(openId: number, session: OpenForm): boolean;
