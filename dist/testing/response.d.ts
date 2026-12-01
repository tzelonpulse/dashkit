export interface FlashResponse {
    /** Session bag from the Adonis session client. */
    flashMessages(): object;
    body?(): unknown;
}
export interface RedirectResponse {
    header(name: string): string | undefined;
    redirects(): string[];
    body(): unknown;
    request?: {
        request?: {
            get?(name: string): string | undefined;
        };
    };
}
/**
 * `success` and `error` are the session keys the layout toasts.
 * A followed Inertia visit consumes the session bag; the same keys are then
 * on the page's shared `props.flash`.
 */
export declare function assertActionFlash(response: FlashResponse, expected: {
    success?: string | RegExp;
    error?: string | RegExp;
}): void;
/**
 * A path matches the redirect location. `{ back: true }` matches the
 * request `Referer` (path and query). A path with no `?` ignores the query.
 */
export declare function assertActionRedirect(response: RedirectResponse, expected: string | {
    back: true;
}): void;
