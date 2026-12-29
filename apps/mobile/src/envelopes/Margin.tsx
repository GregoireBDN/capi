import { useEffect, useRef, useState } from 'react'
import {
  draftOf,
  MARGIN_MAX_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeEstimateDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { Card } from '#/ui/Card'
import { toastFailed } from '#/ui/Toast'
import { saveEstimate } from './queries'
import { StepFigure } from './StepFigure'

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
 * last under the lines: the owner's « C · Grand chiffre » (2026-12-25), the
 * margin as a big figure between − and +, by 5 % up to 50 % (0 % = no
 * margin), over what it adds. No panel and no « Enregistrer »: a tap is
 * kept.
 */
export function Margin({
  envelopeId,
  estimate,
}: {
  envelopeId: string
  estimate: EnvelopeEstimateDto
}) {
  const { bp, step } = useMargin(envelopeId, estimate)
  const cents = marginCents({ ...draftOf(estimate), marginBp: bp })
  return (
    <Card
      style={{
        borderRadius: 30,
        paddingHorizontal: 14,
        paddingTop: 4,
        paddingBottom: 14,
      }}
    >
      <StepFigure
        value={`${bp / 100} %`}
        note={`Marge · + ${formatWholeEuros(cents)}`}
        less={{ label: 'Marge, moins 5 %', off: bp <= 0 }}
        more={{ label: 'Marge, plus 5 %', off: bp >= MARGIN_MAX_BP }}
        onStep={step}
      />
    </Card>
  )
}
