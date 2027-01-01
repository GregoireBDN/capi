import { PLACE_NAMES } from '@capi/shared/document-filing'
import type { FilingPlace } from '@capi/shared/document-filing'
import { cn, IconDisc } from '@capi/ui'
import { KIND_LOOK } from '#/components/documents'

/** Each place's icon and hue, those of its documents in the vault. */
export const PLACE_LOOK = {
  statement: KIND_LOOK.bank_statement,
  payslip: KIND_LOOK.payslip,
  receipt: KIND_LOOK.receipt,
  other: KIND_LOOK.other,
} satisfies Record<FilingPlace, unknown>

/** Where the document goes: a white tile each, the chosen one in blue. */
export function PlaceTiles({
  places,
  value,
  onChange,
}: {
  places: readonly FilingPlace[]
  value: FilingPlace | null
  onChange: (place: FilingPlace) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Où le ranger"
      className="grid grid-cols-4 gap-2 max-[360px]:gap-1.5"
    >
      {places.map((place) => {
        const chosen = place === value
        const { icon: Icon, tone } = PLACE_LOOK[place]
        return (
          <button
            key={place}
            type="button"
            role="radio"
            aria-checked={chosen}
            onClick={() => onChange(place)}
            className={cn(
              'rounded-card flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-[7px] px-0.5 py-[11px] text-[14.5px] font-semibold outline-none max-[360px]:px-0 max-[360px]:text-[11.5px]',
              'focus-visible:ring-ring/85 focus-visible:ring-3 active:translate-y-px',
              chosen ? 'key-primary' : 'card-surface',
            )}
          >
            <IconDisc
              size="lg"
              color={chosen ? 'var(--primary)' : tone}
              tone="tint"
              className={cn(chosen && 'bg-primary-foreground!')}
            >
              <Icon />
            </IconDisc>
            <span className="max-w-full truncate">{PLACE_NAMES[place]}</span>
          </button>
        )
      })}
    </div>
  )
}
