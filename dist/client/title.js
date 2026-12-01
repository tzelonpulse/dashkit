const OPERATION_LABELS = {
    create: 'Create',
    edit: 'Edit',
    view: 'View',
};
export function humanizeTitle(operation, resource, recordId) {
    const name = resource.charAt(0).toUpperCase() + resource.slice(1);
    const id = recordId === undefined ? '' : ` #${recordId}`;
    return `${OPERATION_LABELS[operation]} ${name}${id}`;
}
