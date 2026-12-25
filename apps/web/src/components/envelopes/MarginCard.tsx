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
import { HATCHED } from './EnvelopeAvatar'
import { useSaveEstimate } from './estimate-save'
import { RoundKey } from './RoundKey'

/** 44px whatever the root size: two keys and the figure fit beside the name. */
const KEY = 'size-[44px] [&_svg]:size-[18px]'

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
 * − 10 % + directement sur la page »): hatched last under the lines, what
 * it adds under its name, − / + by 5 % up to 50 %; 0 % = no margin. No
 * panel and no « Enregistrer »: a tap is kept.
 */
export function MarginCard({
  envelope,
}: {
  envelope: EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }
}) {
  const { bp, step } = useMargin(envelope)
  const cents = marginCents({ ...draftOf(envelope.estimate), marginBp: bp })
  const color = 'var(--muted-foreground)'
  return (
    <div
      role="group"
      aria-label="Marge"
      className="card-surface flex min-h-14 w-full items-center gap-2 rounded-2xl py-1.5 pr-2 pl-3 max-[379px]:gap-1"
    >
      <span
        aria-hidden
        className="mr-1 size-9 shrink-0 rounded-full max-[379px]:hidden"
        style={{ background: HATCHED }}
      />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="text-muted-foreground block truncate">Marge</span>
        <span className="text-muted-foreground block text-sm whitespace-nowrap tabular-nums">
          + {formatWholeEuros(cents)}
        </span>
      </span>
      <RoundKey
        label="Marge : − 5 %"
        tone="light"
        color={color}
        className={KEY}
        disabled={bp <= 0}
        onClick={() => step(-1)}
      >
        <MinusIcon />
      </RoundKey>
      <output
        aria-live="polite"
        className="w-[2.9em] shrink-0 max-[379px]:w-[2.6em] text-center font-semibold whitespace-nowrap tabular-nums"
      >
        {bp / 100} %
      </output>
      <RoundKey
        label="Marge : + 5 %"
        tone="light"
        color={color}
        className={KEY}
        disabled={bp >= MARGIN_MAX_BP}
        onClick={() => step(1)}
      >
        <PlusIcon />
      </RoundKey>
    </div>
  )
}
