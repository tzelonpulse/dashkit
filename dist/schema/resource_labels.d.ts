/**
 * `plural` is the nav label, or the humanized resource name, lowercased
 * so it sits in a sentence. `singular` strips a trailing "s" from that
 * plural and capitalizes the first letter — the flash copy rule, applied
 * to the plural so a nav label wins over the raw resource name.
 */
export interface ResourceLabels {
    singular: string;
    plural: string;
}
export declare function resourceLabels(resource: {
    name: string;
    nav?: {
        label?: string;
    };
}): ResourceLabels;
