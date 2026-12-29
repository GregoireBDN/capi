import { useEffect, useRef, useState } from 'react'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import {
  draftOf,
  MARGIN_MAX_BP,
  MARGIN_STEP_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import { stepWords } from '@capi/shared/step-keys'
import { useSaveEstimate } from './estimate-save'
import { StepFigure } from './StepFigure'

const STEP = stepWords(formatBasisPoints(MARGIN_STEP_BP), 'de marge')

/** After the last tap on − / +, how long before the margin is saved. */
const SAVE_AFTER_MS = 500

/**
 * The margin tapped on the page: shown at once, saved once the taps stop
 * (and when the page is left before that).
 */
function useMargin(envelope: EnvelopeDetailDto) {
  const save = useSaveEstimate(envelope)
  const stored = envelope.estimate?.marginBp ?? 0
  /** What was tapped and is not saved yet; null, the stored margin. */
  const [tapped, setTapped] = useState<number | null>(null)
  const waiting = useRef<{ timer: number; send: () => void }>(null)

  function send(bp: number) {
    waiting.current = null
    save.mutate(
      { ...draftOf(envelope.estimate), marginBp: bp === 0 ? null : bp },
      {
        onSettled: () =>
          setTapped((current) => (current === bp ? null : current)),
      },
    )
  }
  function step(direction: 1 | -1) {
    const bp = stepMargin(tapped ?? stored, direction)
    setTapped(bp)
    if (waiting.current) window.clearTimeout(waiting.current.timer)
    const run = () => send(bp)
    waiting.current = {
      timer: window.setTimeout(run, SAVE_AFTER_MS),
      send: run,
    }
  }
  useEffect(
    () => () => {
      if (!waiting.current) return
      window.clearTimeout(waiting.current.timer)
      waiting.current.send()
    },
    [],
  )
  return { bp: tapped ?? stored, step }
}

/**
 * « Marge » on the envelope's page (#1273, from the panel review: « un
 * − 10 % + directement sur la page »), last under the lines: the owner's
 * « C · Grand chiffre » (2026-12-25, he found a one-line card with small
 * grey keys « pas fou »): the margin as a big figure between − and +, by
 * 5 % up to 50 % (0 % = no margin), over « Marge · + 163 € », what it adds.
 * No panel and no « Enregistrer »: a tap is kept.
 */
export function MarginCard({
  envelope,
}: {
  envelope: EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }
}) {
  const { bp, step } = useMargin(envelope)
  const cents = marginCents({ ...draftOf(envelope.estimate), marginBp: bp })
  return (
    <StepFigure
      label="Marge"
      value={`${bp / 100}\u00a0%`}
      note={`Marge · + ${formatWholeEuros(cents)}`}
      less={{ label: STEP.less, off: bp <= 0 }}
      more={{ label: STEP.more, off: bp >= MARGIN_MAX_BP }}
      onStep={step}
    />
  )
}
