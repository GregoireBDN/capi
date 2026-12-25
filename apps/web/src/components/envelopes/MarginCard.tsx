import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import {
  draftOf,
  MARGIN_MAX_BP,
  marginCents,
  stepMargin,
} from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import { useSaveEstimate } from './estimate-save'
import { RoundKey } from './RoundKey'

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
  const color = 'var(--primary)'
  return (
    <div
      role="group"
      aria-label="Marge"
      className="card-surface rounded-card w-full px-3 pt-2 pb-3"
    >
      <div className="flex items-center justify-between gap-2">
        <RoundKey
          label="Marge : − 5 %"
          tone="light"
          color={color}
          disabled={bp <= 0}
          onClick={() => step(-1)}
        >
          <MinusIcon />
        </RoundKey>
        <output
          aria-live="polite"
          className="font-figure min-w-0 flex-1 text-center text-[40px] leading-[56px] whitespace-nowrap tabular-nums"
        >
          {bp / 100} %
        </output>
        <RoundKey
          label="Marge : + 5 %"
          tone="light"
          color={color}
          disabled={bp >= MARGIN_MAX_BP}
          onClick={() => step(1)}
        >
          <PlusIcon />
        </RoundKey>
      </div>
      <p className="text-muted-foreground text-center text-sm tabular-nums">
        Marge · + {formatWholeEuros(cents)}
      </p>
    </div>
  )
}
