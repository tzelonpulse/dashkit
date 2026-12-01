import { fail } from "./fail.js";
export function rowIds(table) {
    return table.rows.map((row) => row.id);
}
export function rowById(table, id) {
    const row = table.rows.find((candidate) => String(candidate.id) === String(id));
    if (row)
        return row;
    const ids = rowIds(table);
    return fail(`no row with id ${id} (rows: ${ids.join(', ')})`, id, ids);
}
