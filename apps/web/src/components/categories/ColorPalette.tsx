import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { isFreeColor } from '@capi/shared/color-wheel'
import { CATEGORY_PALETTE } from '@capi/shared/palette'
import type { CategoryIcon } from '#/api/types.gen'
import { SheetScroll } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { colorWheelPage, RainbowRing } from './ColorWheel'

/** A page as tall as the form was: it takes its height, never its own. */
export const PANEL_PAGE =
  'basis-0! px-4 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]'

/** Discs as wide as the card lets them, ringed on it. */
const SWATCH =
  'relative touch-hitbox flex aspect-square w-full max-w-[46px] items-center justify-center rounded-full ring-offset-[3px] ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** The charts' swatches, then the rainbow, which holds a colour of the wheel. */
function ColorPalette({
  value,
  onChange,
  onFree,
}: {
  /** Lowercase `#rrggbb`. */
  value: string
  onChange: (color: string) => void
  /** « Autre couleur ». */
  onFree: () => void
}) {
  const free = isFreeColor(value)
  return (
    <div
      role="radiogroup"
      aria-label="Couleur"
      className="grid grid-cols-5 justify-items-center gap-x-4 gap-y-5"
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
            {selected && (
              <CheckIcon className="size-5 text-white" strokeWidth={3} />
            )}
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
            className="relative grid size-[70%] place-items-center rounded-full"
            style={{ backgroundColor: value }}
          >
            <CheckIcon className="size-[18px] text-white" strokeWidth={3} />
          </span>
        )}
      </button>
    </div>
  )
}

/** A page of the panel: the swatches, or the wheel behind the rainbow. */
export type ColorStep = 'color' | 'wheel'

/**
 * « Couleur » (#1286, #1519) in the form's place, in the same panel
 * (`HalfFormSheet`): a swatch is taken at once, the rainbow turns to the
 * wheel, whose ‹ comes back here. The app's `PalettePage` and `WheelPage`.
 */
export const colorPages = ({
  value,
  icon,
  onShow,
  onPick,
}: {
  value: string
  icon: CategoryIcon | null
  /** Another page, or null for the form. */
  onShow: (step: ColorStep | null) => void
  onPick: (color: string) => void
}): Record<ColorStep, HalfSheetPage> => {
  const pick = (color: string) => {
    onPick(color)
    onShow(null)
  }
  return {
    color: {
      title: 'Couleur',
      onBack: () => onShow(null),
      content: (
        <SheetScroll className={PANEL_PAGE}>
          <div className="card-surface rounded-card px-4 py-5">
            <ColorPalette
              value={value}
              onChange={pick}
              onFree={() => onShow('wheel')}
            />
          </div>
        </SheetScroll>
      ),
    },
    wheel: colorWheelPage({
      value,
      icon,
      onBack: () => onShow('color'),
      onPick: pick,
    }),
  }
}
