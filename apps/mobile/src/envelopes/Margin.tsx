import { Shield } from 'lucide-react-native'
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
import type { EnvelopeEstimateDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { MoneyCard } from '#/amount/MoneyCard'
import { SliceBar } from '#/amount/SliceBar'
import { StepFigure } from '#/amount/StepFigure'
import { useTapSaved } from '#/amount/use-tap-saved'
import { saveEstimate } from './queries'

const STEP = stepWords(formatBasisPoints(MARGIN_STEP_BP), 'de marge')

/**
 * « Marge » on the envelope's page (#1273, like the web's `MarginCard`),
 * last under the lines: the margin as a big figure between − and +, by 5 % up
 * to 50 % (0 % = no margin), then what is planned and the margin side by
 * side, each saying its amount, and the target they make (#1691). No panel
 * and no « Enregistrer »: a tap is kept.
 */
export function Margin({
  envelopeId,
  estimate,
}: {
  envelopeId: string
  estimate: EnvelopeEstimateDto
}) {
  const { value: bp, set } = useTapSaved(estimate.marginBp ?? 0, (next) =>
    saveEstimate(envelopeId, {
      ...draftOf(estimate),
      marginBp: next === 0 ? null : next,
    }),
  )
  const theme = useTheme()
  const draft = { ...draftOf(estimate), marginBp: bp }
  const planned = linesCents(draft)
  const margin = marginCents(draft)
  const total = formatWholeEuros(planned + margin)
  return (
    <MoneyCard
      badge={{ icon: Shield, color: theme.primary }}
      name="Marge"
      onPage
      facts={[{ label: 'Objectif', value: total, strong: true }]}
    >
      <StepFigure
        value={`${bp / 100}\u00a0%`}
        less={{ label: STEP.less, off: bp <= 0 }}
        more={{ label: STEP.more, off: bp >= MARGIN_MAX_BP }}
        onStep={(by) => set(stepMargin(bp, by))}
      />
      <SliceBar
        slices={marginSlices(planned, margin)}
        color={theme.primary}
        label={`${formatWholeEuros(margin)} de marge sur ${total}`}
      />
    </MoneyCard>
  )
}
