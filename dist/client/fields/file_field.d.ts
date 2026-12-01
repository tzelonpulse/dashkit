import type { FieldProps } from '../types.js';
/**
 * Upload happens on pick, out of band from the form submit (§11.7). The
 * field's value is only ever a string — a temp token or a permanent key —
 * so the form submit stays a plain JSON request.
 */
export declare function FileField({ node, value, error, disabled, onChange }: FieldProps): import("react").JSX.Element;
