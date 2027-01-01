import { useLayoutEffect, useRef } from 'react'
import { cn } from '@capi/ui'
import {
  isReplaced,
  STATEMENTS_LINK,
  statementsLine,
} from '@capi/shared/conversation'
import { AnswerBubble, Said, Waiting } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'
import { AskedBubble } from './AskedBubble'
import type { PickedWord } from './AskedBubble'
import { FilePile } from './FilePile'
import { FilesAnswer } from './FilesAnswer'
import { ListenKey } from './ListenKey'
import { MissedKey } from './MissedKey'
import { StatementsLine } from './StatementsLine'
import type { CapiTurn } from './use-conversation'
import type { Reading } from './use-reader'

/**
 * The questions and the answers as messages (#1670, the owner's « En
 * bulles », 2026-12-29), the newest over the field.
 */
export function Conversation({
  turns,
  keys,
  word,
  onMissed,
  reading,
}: {
  turns: readonly CapiTurn[]
  keys: BubbleKeys
  word: PickedWord
  /** Null on a device without a French voice. */
  reading: Reading | null
  /** A tester's « Ça répond à côté » on the answer of this question. */
  onMissed: (turn: CapiTurn) => void
}) {
  const last = useRef<HTMLDivElement>(null)
  // The new question at the top when its answer is long, at the bottom with
  // it when all fits: the browser stops at the end of the scroll.
  useLayoutEffect(() => {
    const turn = last.current
    // The panel's own scroll holds it, also when the conversation comes back.
    const box = turn?.offsetParent
    if (!turn || !box) return
    const show = () => {
      box.scrollTop = turn.offsetTop - 16
    }
    show()
    // Files are read one by one (#1676): what is said of them grows.
    if (!turns.at(-1)?.given) return
    const grown = new ResizeObserver(show)
    grown.observe(turn)
    return () => grown.disconnect()
  }, [turns])

  const statements = statementsLine(turns)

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
          {statements?.turnId === turn.id && (
            <StatementsLine
              words={statements.words}
              onOpen={() => keys.onOpenLink(STATEMENTS_LINK)}
            />
          )}
          {turn.given ? (
            <>
              <FilePile files={turn.given} />
              <FilesAnswer files={turn.given} onOpenLink={keys.onOpenLink} />
            </>
          ) : (
            <>
              <AskedBubble
                turn={turn}
                word={at === turns.length - 1 ? word : null}
              />
              <Answer
                turn={turn}
                keys={keys}
                replaced={isReplaced(turns, turn)}
                onMissed={onMissed}
                reading={reading}
                word={at === turns.length - 1 ? word : null}
              />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function Answer({
  turn,
  keys,
  onMissed,
  word,
  replaced,
  reading,
}: {
  turn: CapiTurn
  keys: BubbleKeys
  word: PickedWord | null
  replaced: boolean
  reading: Reading | null
  onMissed: (turn: CapiTurn) => void
}) {
  if (turn.reply)
    return (
      // The same question with another word: its old answer fades meanwhile.
      <div
        className={cn(
          'flex items-end gap-[8px] transition-opacity duration-200',
          turn.state === 'asking' && 'opacity-50',
        )}
      >
        <AnswerBubble
          turn={turn}
          reply={turn.reply}
          keys={keys}
          word={word}
          replaced={replaced}
        />
        <div className="flex shrink-0 flex-col gap-[12px]">
          {reading && turn.state === 'answered' && (
            <ListenKey
              isReading={reading.id === turn.id}
              onPress={() => reading.toggle(turn)}
            />
          )}
          <MissedKey onPress={() => onMissed(turn)} />
        </div>
      </div>
    )
  if (turn.state === 'asking') return <Waiting />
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
