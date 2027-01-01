import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { isFreeColor } from '@capi/shared/color-wheel'
import { CATEGORY_PALETTE } from '@capi/shared/palette'
import { RainbowRing } from './ColorWheel'

/** 30px dots, their touch target still 44px, ringed on the card. */
const SWATCH =
  'relative touch-hitbox flex size-[30px] shrink-0 items-center justify-center rounded-full ring-offset-[3px] ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * Colour choice for a category or an envelope (#1286): the charts' swatches,
 * two even lines of five, the last one the rainbow: it opens the wheel
 * (`colorWheelPage`) and holds the colour taken there.
 */
export function ColorPalette({
  value,
  onChange,
  onFree,
  label,
}: {
  /** Lowercase `#rrggbb`. */
  value: string
  onChange: (color: string) => void
  /** « Autre couleur ». */
  onFree: () => void
  /** Accessible name of the group, e.g. "Couleur de Courses". */
  label: string
}) {
  const free = isFreeColor(value)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-5 justify-items-center gap-y-[14px]"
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
            onClick={() => onChange(swatch.value)}
            className={cn(SWATCH, selected && 'ring-foreground ring-2')}
            style={{ backgroundColor: swatch.value }}
          >
            {selected && <CheckIcon className="size-4 text-white" />}
          </button>
        )
      })}
      <button
        type="button"
        role="radio"
        aria-checked={free}
        aria-label="Autre couleur"
        title="Autre couleur"
        onClick={onFree}
        className={cn(SWATCH, free && 'ring-foreground ring-2')}
      >
        <RainbowRing size={30} width={15} className="absolute inset-0" />
        {free && (
          <span
            className="relative grid size-[21px] place-items-center rounded-full"
            style={{ backgroundColor: value }}
          >
            <CheckIcon className="size-3.5 text-white" strokeWidth={3} />
          </span>
        )}
      </button>
    </div>
  )
}
