import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { router, useForm, useHttp } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { beginOpen, closeOpen, initialOpenForm, isCurrentOpen } from './lazy_form.js';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, } from '../ui/alert-dialog.js';
import { Button } from '../ui/button.js';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.js';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, } from '../ui/dialog.js';
import { NodeResolver } from '../resolver.js';
function actionData(props) {
    return props.action.bulk
        ? { recordIds: props.recordIds, context: props.context }
        : { recordId: props.recordId, context: props.context };
}
/**
 * Tables pass `onRefresh` and only need the toast and field errors; the
 * table reloads itself. A record page has no refresh callback, so the
 * visit replaces the page. `preserveState: 'errors'` keeps a modal open
 * when Vine flashed field errors and remounts the page on success, because
 * `router.post` would otherwise keep the old form values.
 */
function actionVisit(props, hooks) {
    return {
        preserveScroll: true,
        ...(props.onRefresh
            ? { only: ['errors', 'flash'], preserveState: true }
            : { preserveState: 'errors' }),
        onSuccess: () => {
            hooks?.beforeSuccess?.();
            props.onDone?.();
            if (props.onRefresh)
                void props.onRefresh();
        },
        onFinish: hooks?.onFinish,
    };
}
function postAction(props, onFinish) {
    router.post(props.action.url, actionData(props), actionVisit(props, { onFinish }));
}
function collectFormValues(nodes) {
    const values = {};
    for (const node of nodes) {
        if ('children' in node)
            Object.assign(values, collectFormValues(node.children));
        else
            values[node.key] = node.value;
    }
    return values;
}
function variantFor(action) {
    return action.color === 'danger' ? 'destructive' : 'outline';
}
function statusOf(error) {
    return error.response?.status;
}
function ConfirmActionButton(props) {
    const { action } = props;
    const [posting, setPosting] = useState(false);
    return (_jsxs(AlertDialog, { children: [_jsx(AlertDialogTrigger, { asChild: true, children: _jsx(Button, { variant: variantFor(action), size: "sm", children: action.label }) }), _jsxs(AlertDialogContent, { children: [_jsxs(AlertDialogHeader, { children: [_jsx(AlertDialogTitle, { children: action.confirm?.heading }), action.confirm?.body && (_jsx(AlertDialogDescription, { children: action.confirm.body }))] }), _jsxs(AlertDialogFooter, { children: [_jsx(AlertDialogCancel, { children: "Cancel" }), _jsx(AlertDialogAction, { disabled: posting, onClick: () => {
                                    setPosting(true);
                                    postAction(props, () => setPosting(false));
                                }, children: action.confirm?.submit ?? action.label })] })] })] }));
}
function ActionModalForm({ action, nodes, recordId, context, onClose, onDone, onRefresh, }) {
    const form = useForm({
        ...collectFormValues(nodes),
        recordId,
        context,
    });
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "flex flex-col gap-4", children: nodes.map((node) => (_jsx(NodeResolver, { node: node, values: form.data, errors: form.errors, onChange: (key, value) => form.setData(key, value) }, node.key))) }), _jsxs(DialogFooter, { children: [_jsx(Button, { variant: "outline", onClick: onClose, children: "Cancel" }), _jsx(Button, { disabled: form.processing, onClick: () => {
                            form.post(action.url, {
                                ...actionVisit({ onDone, onRefresh }, { beforeSuccess: onClose }),
                                errorBag: `action.${action.name}`,
                            });
                        }, children: action.label })] })] }));
}
function FormActionButton(props) {
    const { action } = props;
    const lazy = action.form === 'lazy';
    const eagerForm = Array.isArray(action.form) ? action.form : [];
    const [open, setOpen] = useState(false);
    const [loadedForm, setLoadedForm] = useState(null);
    const [loading, setLoading] = useState(false);
    const sessionRef = useRef(initialOpenForm());
    const http = useHttp();
    const nodes = lazy ? loadedForm : eagerForm;
    function close() {
        http.cancel();
        sessionRef.current = closeOpen(sessionRef.current);
        setLoadedForm(null);
        setLoading(false);
        setOpen(false);
    }
    function onOpenChange(next) {
        if (!next) {
            close();
            return;
        }
        setOpen(true);
        if (!lazy)
            return;
        http.cancel();
        const begun = beginOpen(sessionRef.current, props.recordId ?? null);
        sessionRef.current = begun.session;
        setLoadedForm(null);
        setLoading(true);
        if (!action.formUrl) {
            setLoading(false);
            setOpen(false);
            toast.error('Action failed');
            return;
        }
        const openId = begun.openId;
        const recordId = begun.session.recordId;
        const url = `${action.formUrl}?recordId=${encodeURIComponent(String(recordId ?? ''))}`;
        void http
            .get(url)
            .then((body) => {
            if (!isCurrentOpen(openId, sessionRef.current))
                return;
            const payload = body;
            setLoadedForm(payload.form ?? []);
            setLoading(false);
        })
            .catch((error) => {
            if (!isCurrentOpen(openId, sessionRef.current))
                return;
            setLoading(false);
            setOpen(false);
            const status = statusOf(error);
            if (status === 403 || status === 404) {
                toast.error(status === 404 ? 'Not found' : 'Not authorized');
                if (props.onForbidden)
                    void props.onForbidden();
                return;
            }
            toast.error('Action failed');
        });
    }
    return (_jsxs(Dialog, { open: open, onOpenChange: onOpenChange, children: [_jsx(DialogTrigger, { asChild: true, children: _jsx(Button, { variant: variantFor(action), size: "sm", children: action.label }) }), _jsxs(DialogContent, { children: [_jsx(DialogHeader, { children: _jsx(DialogTitle, { children: action.label }) }), lazy && loading ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex flex-col gap-3", "aria-busy": "true", children: [_jsx("span", { className: "sr-only", children: "Loading form" }), _jsx("div", { className: "bg-muted h-4 w-24 animate-pulse rounded" }), _jsx("div", { className: "bg-muted h-9 animate-pulse rounded-md" })] }), _jsxs(DialogFooter, { children: [_jsx(Button, { variant: "outline", onClick: close, children: "Cancel" }), _jsx(Button, { disabled: true, children: action.label })] })] })) : (nodes && (_jsx(ActionModalForm, { action: action, nodes: nodes, recordId: props.recordId, context: props.context, onClose: close, onDone: props.onDone, onRefresh: props.onRefresh }, String(props.recordId ?? ''))))] })] }));
}
function PlainActionButton(props) {
    const { action } = props;
    const [posting, setPosting] = useState(false);
    return (_jsx(Button, { variant: variantFor(action), size: "sm", disabled: posting, onClick: () => {
            setPosting(true);
            postAction(props, () => setPosting(false));
        }, children: action.label }));
}
/**
 * A native `disabled` button gets no pointer or focus events, so the reason
 * would be unreachable. `aria-disabled` keeps it in tab order. Radix points
 * `aria-describedby` at the tooltip content while it is open. One provider
 * lives on the shell.
 */
function DeniedActionButton({ action, reason }) {
    return (_jsxs(Tooltip, { children: [_jsx(TooltipTrigger, { asChild: true, children: _jsx(Button, { type: "button", variant: variantFor(action), size: "sm", "aria-disabled": "true", className: "opacity-50", onClick: (event) => {
                        event.preventDefault();
                    }, children: action.label }) }), _jsx(TooltipContent, { children: reason })] }));
}
export function ActionButton(props) {
    if (props.disabledReason) {
        return _jsx(DeniedActionButton, { action: props.action, reason: props.disabledReason });
    }
    if (props.action.form)
        return _jsx(FormActionButton, { ...props });
    if (props.action.confirm)
        return _jsx(ConfirmActionButton, { ...props });
    return _jsx(PlainActionButton, { ...props });
}
