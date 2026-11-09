import { Link } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { formatNumberValue } from '#shared/column_format'
import { isSafeWidgetUrl } from '#shared/widget_url'
import type { WidgetKind, WidgetSchema } from '../../schema/widget_types.js'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.js'

type WidgetRenderer<K extends WidgetKind> = (
  widget: Extract<WidgetSchema, { kind: K }>
) => ReactNode

function formatStatValue(value: number | string): string {
  return formatNumberValue(value, {})
}

const statWidget: WidgetRenderer<'stat'> = (widget) => {
  const card = (
    <Card className="h-full">
      <CardHeader className="gap-1">
        <CardDescription>{widget.label}</CardDescription>
        <CardTitle
          className={
            widget.state.status === 'error'
              ? 'text-lg font-medium text-muted-foreground'
              : 'text-3xl font-semibold tracking-tight'
          }
        >
          {widget.state.status === 'error' ? "Couldn't load" : formatStatValue(widget.state.value)}
        </CardTitle>
      </CardHeader>
      {widget.description ? (
        <CardContent>
          <p className="text-sm text-muted-foreground">{widget.description}</p>
        </CardContent>
      ) : null}
    </Card>
  )

  if (!widget.url || !isSafeWidgetUrl(widget.url)) return card
  if (widget.url.startsWith('/')) {
    return (
      <Link
        href={widget.url}
        className="block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {card}
      </Link>
    )
  }
  return (
    <a
      href={widget.url}
      className="block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {card}
    </a>
  )
}

/**
 * One renderer per `WidgetKind`. A missing kind fails typecheck.
 * The dashboard page only looks a renderer up.
 */
const widgetRenderers: { [K in WidgetKind]: WidgetRenderer<K> } = {
  stat: statWidget,
}

export function renderWidget(widget: WidgetSchema): ReactNode {
  switch (widget.kind) {
    case 'stat':
      return widgetRenderers.stat(widget)
    default: {
      const exhaustive: never = widget.kind
      return exhaustive
    }
  }
}
