import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { saidBy } from '@capi/shared/conversation'
import { AnswerBubble, Said } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'
import type { CapiTurn } from './use-conversation'

/**
 * The questions and the answers as messages (#1670, the owner's « En
 * bulles », 2026-12-29), the newest over the field.
 */
export function Conversation({
  turns,
  keys,
  scroller,
}: {
  turns: readonly CapiTurn[]
  keys: BubbleKeys
  scroller: RefObject<HTMLDivElement | null>
}) {
  const last = useRef<HTMLDivElement>(null)
  // The new question at the top when its answer is long, at the bottom with
  // it when all fits: the browser stops at the end of the scroll.
  useLayoutEffect(() => {
    const box = scroller.current
    if (box && last.current) box.scrollTop = last.current.offsetTop - 16
  }, [turns, scroller])

  return (
    <div
      role="log"
      aria-label="Conversation"
      className="flex min-h-full flex-col justify-end gap-[12px]"
    >
      {turns.map((turn, at) => (
        <div
          key={turn.id}
          ref={at === turns.length - 1 ? last : undefined}
          className="flex flex-col gap-[12px]"
        >
          <p className="key-primary bubble-in ml-auto w-fit max-w-[82%] rounded-[22px] rounded-br-[6px] px-[16px] py-[10px] text-[17px] leading-snug break-words">
            {saidBy(turn)}
          </p>
          <Answer turn={turn} keys={keys} />
        </div>
      ))}
    </div>
  )
}

function Answer({ turn, keys }: { turn: CapiTurn; keys: BubbleKeys }) {
  if (turn.reply)
    return <AnswerBubble turn={turn} reply={turn.reply} keys={keys} />
  if (turn.state === 'asking')
    return (
      <div className="bubble-wait">
        <Said>
          <span className="sr-only">Un instant</span>
          <span aria-hidden className="bubble-dots">
            <i />
            <i />
            <i />
          </span>
        </Said>
      </div>
    )
  return (
    <Said>
      <p className="text-[16px] font-semibold">Pas de réponse.</p>
      <button
        type="button"
        onClick={() => keys.onAsk(turn)}
        className="text-primary touch-hitbox focus-visible:ring-ring/85 relative mt-[4px] min-h-[36px] rounded-[10px] text-[16px] font-semibold outline-none focus-visible:ring-3"
      >
        Réessayer
      </button>
    </Said>
  )
}
