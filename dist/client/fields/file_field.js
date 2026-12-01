import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Button } from '../ui/button.js';
import { Input } from '../ui/input.js';
import { FieldShell } from './field_shell.js';
function xsrfToken() {
    const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}
/**
 * Upload happens on pick, out of band from the form submit (§11.7). The
 * field's value is only ever a string — a temp token or a permanent key —
 * so the form submit stays a plain JSON request.
 */
export function FileField({ node, value, error, disabled, onChange }) {
    const fileNode = node;
    const [preview, setPreview] = useState(fileNode.valuePreviewUrl);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState(null);
    async function handlePick(file) {
        if (!file)
            return;
        setUploading(true);
        setUploadError(null);
        try {
            const body = new FormData();
            body.append('file', file);
            const response = await fetch(fileNode.upload.endpoint, {
                method: 'POST',
                headers: { 'x-xsrf-token': xsrfToken() },
                body,
            });
            if (!response.ok) {
                setUploadError(`Upload failed (${response.status})`);
                return;
            }
            const stored = (await response.json());
            setPreview(stored.previewUrl);
            onChange(stored.token);
        }
        catch {
            setUploadError('Upload failed');
        }
        finally {
            setUploading(false);
        }
    }
    function handleRemove() {
        onChange(null);
        setPreview(null);
    }
    const hasValue = typeof value === 'string' && value !== '';
    return (_jsx(FieldShell, { node: node, error: error ?? uploadError ?? undefined, children: _jsxs("div", { className: "flex flex-col gap-2", children: [preview && (_jsx("img", { src: preview, alt: node.label, className: "max-h-40 w-fit rounded-md border object-contain" })), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Input, { id: node.key, type: "file", accept: fileNode.accept?.join(','), disabled: disabled || uploading, onChange: (event) => {
                                void handlePick(event.target.files?.[0]);
                            } }), hasValue && !disabled && (_jsx(Button, { type: "button", variant: "ghost", size: "sm", onClick: handleRemove, children: "Remove" }))] }), uploading && _jsx("p", { className: "text-sm text-muted-foreground", children: "Uploading\u2026" })] }) }));
}
