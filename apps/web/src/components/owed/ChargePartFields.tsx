import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { partSlices } from '@capi/shared/charge-part'
import type { ChargePart } from '@capi/shared/charge-part'
import { slicesLabel, WHOLE_BPS } from '@capi/shared/usual-share'
import { AmountField, SliceBar } from '#/components/amount'
import { CONTACT_PART } from './ContactAvatar'
import { PartFigure } from './PartFigure'

/**
 * Someone's part of each charge of a subscription (#1879): a percentage
 * between − and +, or a fixed amount, over the bar of who pays what.
 */
export function ChargePartFields({
  name,
  chargeCents,
  each,
  part,
  invalid = false,
  onChange,
}: {
  name: string
  /** What a charge usually is. */
  chargeCents: number
  each: 'prélèvement' | 'versement'
  part: ChargePart
  invalid?: boolean
  onChange: (part: ChargePart) => void
}) {
  return (
    <div className="card-surface rounded-card space-y-4 p-4">
      <SegmentedControl
        fullWidth
        aria-label={`Part de ${name}`}
        value={part.how}
        onValueChange={(how) => onChange({ ...part, how })}
      >
        <SegmentedControlItem value="percent">Pourcentage</SegmentedControlItem>
        <SegmentedControlItem value="amount">Montant</SegmentedControlItem>
      </SegmentedControl>
      {part.how === 'percent' ? (
        <PartFigure
          name={name}
          bps={part.bps}
          max={WHOLE_BPS}
          chargeCents={chargeCents}
          onChange={(bps) => onChange({ ...part, bps })}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Chaque {each}</span>
            <AmountField
              aria-label={`Part de ${name} de chaque ${each}`}
              placeholder="0,00"
              groupClassName="w-[8rem]"
              className="text-right"
              value={part.amount}
              onValueChange={(amount) => onChange({ ...part, amount })}
              aria-invalid={invalid || undefined}
            />
          </div>
          {chargeCents > 0 && (
            <ChargeBar part={part} name={name} chargeCents={chargeCents} />
          )}
        </>
      )}
    </div>
  )
}

function ChargeBar({
  part,
  name,
  chargeCents,
}: {
  part: ChargePart
  name: string
  chargeCents: number
}) {
  const slices = partSlices(part, name, chargeCents)
  return (
    <SliceBar
      slices={slices}
      color="var(--primary)"
      oweColor={CONTACT_PART}
      label={slicesLabel(slices)}
    />
  )
}
