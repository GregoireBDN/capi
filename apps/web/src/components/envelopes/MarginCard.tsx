import { ShieldIcon } from 'lucide-react'
import { useId } from 'react'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import {
  draftOf,
  linesCents,
  MARGIN_MAX_BP,
  MARGIN_STEP_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { marginSlices } from '@capi/shared/figure-bar'
import { formatWholeEuros } from '@capi/shared/money'
import { stepWords } from '@capi/shared/step-keys'
import { SliceBar, StepFigure, useTapSaved } from '#/components/amount'
import { MoneyCard } from '#/components/sheets'
import { useSaveEstimate } from './estimate-save'

const STEP = stepWords(formatBasisPoints(MARGIN_STEP_BP), 'de marge')

/**
 * The margin tapped on the page: shown at once, saved once the taps stop
 * (and when the page is left before that).
 */
function useMargin(envelope: EnvelopeDetailDto) {
  const save = useSaveEstimate(envelope)
  const { value: bp, set } = useTapSaved(
    envelope.estimate?.marginBp ?? 0,
    (next, onSettled) =>
      save.mutate(
        { ...draftOf(envelope.estimate), marginBp: next === 0 ? null : next },
        { onSettled },
      ),
  )
  return { bp, step: (by: 1 | -1) => set(stepMargin(bp, by)) }
}

/**
 * « Marge » on the envelope's page (#1273, from the panel review: « un
 * − 10 % + directement sur la page »), last under the lines: the margin as a
 * big figure between − and +, by 5 % up to 50 % (0 % = no margin), then what
 * is planned and the margin side by side, each saying its amount, and the
 * target they make (#1691). No panel and no « Enregistrer »: a tap is kept.
 */
export function MarginCard({
  envelope,
}: {
  envelope: EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }
}) {
  const id = useId()
  const { bp, step } = useMargin(envelope)
  const draft = { ...draftOf(envelope.estimate), marginBp: bp }
  const planned = linesCents(draft)
  const margin = marginCents(draft)
  const total = formatWholeEuros(planned + margin)
  return (
    <MoneyCard
      id={id}
      onPage
      badge={{
        color: 'var(--primary)',
        children: <ShieldIcon aria-hidden strokeWidth={1.9} />,
      }}
      name="Marge"
      facts={[{ label: 'Objectif', value: total, strong: true }]}
    >
      <StepFigure
        label="Marge"
        value={`${bp / 100}\u00a0%`}
        less={{ label: STEP.less, off: bp <= 0 }}
        more={{ label: STEP.more, off: bp >= MARGIN_MAX_BP }}
        onStep={step}
      />
      <SliceBar
        slices={marginSlices(planned, margin)}
        color="var(--primary)"
        label={`${formatWholeEuros(margin)} de marge sur ${total}`}
      />
    </MoneyCard>
  )
}
