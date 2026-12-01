import type { CustomFieldProps } from '@tzelonpulse/dashkit/types'

export function ColorField({ label, value, props, error, disabled, onChange }: CustomFieldProps<'color'>) {
  const selected = typeof value === 'string' ? value : ''

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-2">
        {props.swatches.map((swatch) => (
          <button
            key={swatch}
            type="button"
            role="radio"
            aria-checked={selected === swatch}
            aria-label={swatch}
            disabled={disabled}
            onClick={() => onChange(swatch)}
            className="size-7 rounded-full border"
            style={{
              backgroundColor: swatch,
              outline: selected === swatch ? '2px solid currentColor' : undefined,
              outlineOffset: 2,
            }}
          />
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  )
}
