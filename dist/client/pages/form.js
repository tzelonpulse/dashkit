import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Link, router, useForm } from '@inertiajs/react';
import { ActionBar } from '../actions/action_bar.js';
import { AdminShell } from '../admin_shell.js';
import { PageHeader } from '../page_header.js';
import { ActiveTabsContext, useTabsState } from '../layouts/active_tabs.js';
import { RelationManagers } from '../relation_managers.js';
import { Button } from '../ui/button.js';
import { cn } from '../lib/utils.js';
import { collectValues } from '../collect_values.js';
import { NodeResolver } from '../resolver.js';
import { humanizeTitle } from '../title.js';
function FormHeading({ schema }) {
    const editUrl = schema.meta.submit.url + '/edit';
    return (_jsx(PageHeader, { title: humanizeTitle(schema.operation, schema.resource, schema.record?.id), actions: _jsxs(_Fragment, { children: [schema.operation === 'view' && schema.meta.abilities.update && (_jsx(Button, { variant: "outline", size: "sm", asChild: true, children: _jsx(Link, { href: editUrl, children: "Edit" }) })), _jsx(ActionBar, { actions: schema.meta.actions, disabledActions: schema.meta.disabledActions, recordId: schema.record?.id ?? null, context: "record" })] }) }));
}
function FormFrame({ schema, nav, relations, children, }) {
    return (_jsx(AdminShell, { nav: nav, children: _jsxs("div", { className: cn('mx-auto flex w-full flex-col gap-6 p-6', relations ? 'max-w-5xl' : 'max-w-3xl'), children: [schema.meta.back && (_jsx(Link, { href: schema.meta.back.url, className: "text-sm text-muted-foreground hover:underline", children: schema.meta.back.label })), children, relations && _jsx(RelationManagers, { relations: relations })] }) }));
}
/** The view operation renders read-only entries (infolist), not dead inputs. */
function ResourceInfolist({ schema, nav, relations }) {
    const values = collectValues(schema);
    const tabs = useTabsState(schema.layout);
    return (_jsxs(FormFrame, { schema: schema, nav: nav, relations: relations, children: [_jsx(FormHeading, { schema: schema }), _jsx(ActiveTabsContext.Provider, { value: tabs, children: _jsx("div", { "data-slot": "infolist", className: "flex flex-col gap-6", children: schema.layout.map((node) => (_jsx(NodeResolver, { node: node, values: values, errors: {}, display: true, onChange: () => { } }, node.key))) }) })] }));
}
function ResourceEditForm({ schema, nav, relations }) {
    const form = useForm(collectValues(schema));
    const tabs = useTabsState(schema.layout);
    function handleChange(key, value) {
        form.setData(key, value);
        if (schema.meta.reloadOn.includes(key)) {
            // Server recomputes visibility/options against the current form state;
            // only the schema prop is swapped — local values live in form state.
            // Keep ?relation= so the active manager survives the reload.
            const relation = new URLSearchParams(window.location.search).get('relation');
            router.reload({
                only: ['schema'],
                data: { ...form.data, [key]: value, ...(relation ? { relation } : {}) },
            });
        }
    }
    function handleSubmit(event) {
        event.preventDefault();
        const options = {
            onError(errors) {
                tabs.onErrors(errors);
            },
        };
        if (schema.meta.submit.method === 'post') {
            form.post(schema.meta.submit.url, options);
        }
        else {
            form.put(schema.meta.submit.url, options);
        }
    }
    return (_jsxs(FormFrame, { schema: schema, nav: nav, relations: relations, children: [_jsx(FormHeading, { schema: schema }), _jsx(ActiveTabsContext.Provider, { value: tabs, children: _jsxs("form", { onSubmit: handleSubmit, className: "flex flex-col gap-6", children: [schema.layout.map((node) => (_jsx(NodeResolver, { node: node, values: form.data, errors: form.errors, onChange: handleChange }, node.key))), _jsx("div", { className: "flex justify-end", children: _jsx(Button, { type: "submit", disabled: form.processing || !schema.meta.abilities.update, children: "Save" }) })] }) })] }));
}
/**
 * One generic page for every resource.
 * The key is the submit URL, so saving a comment and returning to the post
 * remounts with the post's values. A reactive reload keeps that URL, and
 * the edits in progress stay.
 */
export default function ResourceFormPage({ schema, nav, relations }) {
    if (schema.operation === 'view') {
        return (_jsx(ResourceInfolist, { schema: schema, nav: nav, relations: relations }, `${schema.resource}:view:${schema.record?.id ?? ''}`));
    }
    return (_jsx(ResourceEditForm, { schema: schema, nav: nav, relations: relations }, `${schema.operation}:${schema.meta.submit.url}`));
}
