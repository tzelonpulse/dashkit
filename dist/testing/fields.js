/** Layouts and repeater templates. One walk for every field helper. */
export function collectFields(nodes, into = []) {
    for (const node of nodes) {
        if ('children' in node) {
            collectFields(node.children, into);
            continue;
        }
        into.push(node);
        if (node.type === 'repeater')
            collectFields(node.template, into);
    }
    return into;
}
