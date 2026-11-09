interface UnknownNodeProps {
  type: string
}

/** Unregistered built-in type or custom component name. */
export function UnknownNode({ type }: UnknownNodeProps) {
  return (
    <p className="rounded-md border border-destructive p-2 text-sm text-destructive">
      Unknown node type: "{type}" — no renderer registered.
    </p>
  )
}
