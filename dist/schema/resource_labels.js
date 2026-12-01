import { humanize } from "../fields.js";
export function resourceLabels(resource) {
    const plural = (resource.nav?.label ?? humanize(resource.name)).toLowerCase();
    const stripped = plural.endsWith('s') ? plural.slice(0, -1) : plural;
    const singular = stripped.charAt(0).toUpperCase() + stripped.slice(1);
    return { singular, plural };
}
