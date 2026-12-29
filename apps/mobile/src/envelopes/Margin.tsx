import { Shield } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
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
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { MoneyCard } from '#/amount/MoneyCard'
import { SliceBar } from '#/amount/SliceBar'
import { toastFailed } from '#/ui/Toast'
import { saveEstimate } from './queries'
import { StepFigure } from './StepFigure'

const STEP = stepWords(formatBasisPoints(MARGIN_STEP_BP), 'de marge')

/** After the last tap on − / +, how long before the margin is saved. */
const SAVE_AFTER_MS = 500

/**
 * The margin tapped on the page: shown at once, saved once the taps stop
 * (and when the page is left before that). A refused save is said and the
 * stored margin shows again.
 */
function useMargin(envelopeId: string, estimate: EnvelopeEstimateDto) {
  const stored = estimate.marginBp ?? 0
  /** What was tapped and is not saved yet; null, the stored margin. */
  const [tapped, setTapped] = useState<number | null>(null)
  const waiting = useRef<{
    timer: ReturnType<typeof setTimeout>
    send: () => void
  } | null>(null)
  const latest = useRef(estimate)
  latest.current = estimate

  async function send(bp: number) {
    waiting.current = null
    try {
      await saveEstimate(envelopeId, {
        ...draftOf(latest.current),
        marginBp: bp === 0 ? null : bp,
      })
      haptic.done()
    } catch (problem) {
      haptic.refused()
      toastFailed(saveFailure(problem))
    }
    setTapped((current) => (current === bp ? null : current))
  }
  function step(direction: 1 | -1) {
    const bp = stepMargin(tapped ?? stored, direction)
    setTapped(bp)
    if (waiting.current) clearTimeout(waiting.current.timer)
    const run = () => void send(bp)
    waiting.current = { timer: setTimeout(run, SAVE_AFTER_MS), send: run }
  }
  useEffect(
    () => () => {
      if (!waiting.current) return
      clearTimeout(waiting.current.timer)
      waiting.current.send()
    },
    [],
  )
  return { bp: tapped ?? stored, step }
}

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
  const { bp, step } = useMargin(envelopeId, estimate)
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
        onStep={step}
      />
      <SliceBar
        slices={marginSlices(planned, margin)}
        color={theme.primary}
        label={`${formatWholeEuros(margin)} de marge sur ${total}`}
      />
    </MoneyCard>
  )
}
