import { jsxs as _jsxs } from "react/jsx-runtime";
/** Unregistered built-in type or custom component name. */
export function UnknownNode({ type }) {
    return (_jsxs("p", { className: "rounded-md border border-destructive p-2 text-sm text-destructive", children: ["Unknown node type: \"", type, "\" \u2014 no renderer registered."] }));
}
