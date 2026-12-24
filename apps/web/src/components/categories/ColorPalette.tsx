import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { CATEGORY_PALETTE } from '@capi/shared/palette'

interface ColorPaletteProps {
  /** Lowercase `#rrggbb`. */
  value: string
  onChange: (color: string) => void
  /** Accessible name of the group, e.g. "Couleur de Courses". */
  label: string
  disabled?: boolean
  /** Two even lines of five small dots, for a card (#1286). */
  grid?: boolean
}

const SWATCH =
  'relative flex size-8 shrink-0 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

/** 30px dots, their touch target still 44px, ringed on the card. */
const GRID =
  'grid grid-cols-5 justify-items-center gap-y-[14px] [&>*]:size-[30px] [&>*]:ring-offset-card [&>*]:ring-offset-[3px] [&>*]:touch-hitbox [&>label]:border-0'

/**
 * Colour choice for a category: the chart palette as 44px swatches, plus the
 * system colour picker for any other colour.
 */
export function ColorPalette({
  value,
  onChange,
  label,
  disabled,
  grid = false,
}: ColorPaletteProps) {
  const custom = !CATEGORY_PALETTE.some((swatch) => swatch.value === value)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={grid ? GRID : 'flex flex-wrap gap-2'}
    >
      {CATEGORY_PALETTE.map((swatch) => {
        const selected = swatch.value === value
        return (
          <button
            key={swatch.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={swatch.label}
            disabled={disabled}
            onClick={() => onChange(swatch.value)}
            className={cn(SWATCH, selected && 'ring-foreground ring-2')}
            style={{ backgroundColor: swatch.value }}
          >
            {selected && <CheckIcon className="size-4 text-white" />}
          </button>
        )
      })}
      <label
        className={cn(
          SWATCH,
          'border-border cursor-pointer overflow-hidden border border-dashed focus-within:ring-2 focus-within:ring-ring',
          custom && 'ring-foreground ring-2',
        )}
        style={custom ? { backgroundColor: value } : undefined}
        title="Autre couleur"
      >
        <span className="sr-only">Autre couleur</span>
        {custom && <CheckIcon aria-hidden className="size-4 text-white" />}
        {!custom && (
          <span
            aria-hidden="true"
            className={cn(
              'rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]',
              grid ? 'size-full' : 'size-5',
            )}
          />
        )}
        <input
          type="color"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.toLowerCase())}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  )
}
