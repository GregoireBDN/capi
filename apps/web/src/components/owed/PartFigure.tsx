import {
  amountSlices,
  amountsOf,
  percentSlices,
  percentText,
  shareSteps,
  slicesLabel,
  stepShare,
  WHOLE_BPS,
} from '@capi/shared/usual-share'
import { SliceBar, StepFigure } from '#/components/amount'
import { CONTACT_PART } from './ContactAvatar'

/**
 * Someone's part between − and +, by 5 %, over the bar of who pays what
 * (#1879): « Toi 60 % | Camille 40 % ».
 */
export function PartFigure({
  name,
  bps,
  others = [],
  max,
  chargeCents = 0,
  onChange,
}: {
  name: string
  bps: number
  /** The other people a category is shared with. */
  others?: readonly { name: string; bps: number }[]
  /** What is not the others'. */
  max: number
  /** One charge: the bar then says euros. */
  chargeCents?: number
  onChange: (bps: number) => void
}) {
  const parts = [...others, { name, bps }]
  const amounts = amountsOf(chargeCents, parts)
  const slices =
    chargeCents > 0
      ? amountSlices(
          chargeCents,
          parts.map((one, i) => ({ name: one.name, amountCents: amounts[i] })),
        )
      : percentSlices(
          WHOLE_BPS - parts.reduce((sum, part) => sum + part.bps, 0),
          parts,
        )
  return (
    <>
      <StepFigure
        label={`Part de ${name}`}
        value={percentText(bps)}
        {...shareSteps(bps, name, max)}
        onStep={(by) => onChange(stepShare(bps, by, max))}
      />
      <SliceBar
        slices={slices}
        color="var(--primary)"
        oweColor={CONTACT_PART}
        label={slicesLabel(slices)}
      />
    </>
  )
}
