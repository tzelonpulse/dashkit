import type { FormSchema, NavSchema, RelationSchema } from '../types.js';
interface ResourceFormPageProps {
    schema: FormSchema;
    relations?: RelationSchema;
    nav?: NavSchema;
}
/**
 * One generic page for every resource.
 * The key is the submit URL, so saving a comment and returning to the post
 * remounts with the post's values. A reactive reload keeps that URL, and
 * the edits in progress stay.
 */
export default function ResourceFormPage({ schema, nav, relations }: ResourceFormPageProps): import("react").JSX.Element;
export {};
