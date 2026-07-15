import { useState } from 'react'
import { Button } from '../ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import { NodeResolver } from '../resolver'
import type { FieldProps, RepeaterNode, SchemaNode } from '../types'

type Row = Record<string, unknown>

function newRowKey(): string {
  return crypto.randomUUID()
}

/** Template defaults for a fresh row — every template key, null values */
function defaultsFor(template: SchemaNode[]): Row {
  const row: Row = {}
  for (const node of template) {
    if (!('children' in node)) row[node.key] = node.value ?? null
  }
  return row
}

function rowTitle(node: RepeaterNode, row: Row, index: number): string {
  const labelled = node.itemLabel && row[node.itemLabel.field]
  if (labelled) return String(labelled)
  return `${node.itemLabel?.fallback ?? 'Item'} ${index + 1}`
}

/** Slice `blocks.0.heading`-style error paths into a per-row error map */
function rowErrors(
  errors: Record<string, string | undefined>,
  repeaterKey: string,
  index: number
): Record<string, string | undefined> {
  const prefix = `${repeaterKey}.${index}.`
  const sliced: Record<string, string | undefined> = {}
  for (const [path, message] of Object.entries(errors)) {
    if (path.startsWith(prefix)) sliced[path.slice(prefix.length)] = message
  }
  return sliced
}

function arrayMove<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export function RepeaterField({ node, value, error, errors, disabled, onChange }: FieldProps) {
  const repeaterNode = node as RepeaterNode
  const rows = (value as Row[] | null) ?? []

  // Sidecar render keys (§10.4): same length/order as rows, never serialized.
  const [rowKeys, setRowKeys] = useState<string[]>(() => rows.map(() => newRowKey()))
  if (rowKeys.length !== rows.length) {
    // external reset (rare): reconcile lengths without touching stable ids
    setRowKeys(
      rows.map((_, index) => rowKeys[index] ?? newRowKey())
    )
  }

  const canAdd = repeaterNode.max === undefined || rows.length < repeaterNode.max
  const canRemove = rows.length > repeaterNode.min

  function setRowValue(index: number, childKey: string, childValue: unknown) {
    onChange(rows.map((row, i) => (i === index ? { ...row, [childKey]: childValue } : row)))
  }

  function addRow() {
    setRowKeys([...rowKeys, newRowKey()])
    onChange([...rows, defaultsFor(repeaterNode.template)])
  }

  function removeRow(index: number) {
    setRowKeys(rowKeys.filter((_, i) => i !== index))
    onChange(rows.filter((_, i) => i !== index))
  }

  function moveRow(from: number, to: number) {
    setRowKeys(arrayMove(rowKeys, from, to))
    onChange(arrayMove(rows, from, to))
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{repeaterNode.label}</span>
        {!disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-auto"
            disabled={!canAdd}
            onClick={addRow}
          >
            Add
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {rows.map((row, index) => (
        <Card key={rowKeys[index]} className="gap-3 py-4">
          <CardHeader className="flex flex-row items-center justify-between px-4">
            <CardTitle className="text-sm">{rowTitle(repeaterNode, row, index)}</CardTitle>
            {!disabled && (
              <div className="flex gap-1">
                {repeaterNode.reorderable && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-auto"
                      disabled={index === 0}
                      onClick={() => moveRow(index, index - 1)}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-auto"
                      disabled={index === rows.length - 1}
                      onClick={() => moveRow(index, index + 1)}
                    >
                      ↓
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-auto text-destructive"
                  disabled={!canRemove}
                  onClick={() => removeRow(index)}
                >
                  Remove
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-4 px-4">
            {repeaterNode.template.map((child) => (
              <NodeResolver
                key={child.key}
                node={child}
                // scope: this row — siblings see each other, like relative $get
                values={row}
                errors={rowErrors(errors ?? {}, repeaterNode.key, index)}
                disabled={disabled}
                onChange={(childKey, childValue) => setRowValue(index, childKey, childValue)}
              />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
