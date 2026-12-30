import { cn } from '@capi/ui'
import type { Changeable } from '@capi/shared/conversation'
import { leftOutWords, piecesOf } from '@capi/shared/conversation-words'
import type { CapiTurn } from './use-conversation'

/** The word of the last question that is being changed, if any. */
export interface PickedWord {
  picked: Changeable | null
  onPick: (part: Changeable) => void
  /** Opens the page where the word Capi does not know is explained. */
  onLearn: () => void
  /** Forgets the word that was just explained. */
  onUndo: () => void
}

/**
 * The user's bubble: on the right, blue. Under its answer, the words Capi
 * read stand out and a tap changes them; the ones it left out are struck
 * through (#1711, the owner's choice).
 */
export function AskedBubble({
  turn,
  word,
}: {
  turn: CapiTurn
  /** Null but for the last question: its keys are the ones over the field. */
  word: PickedWord | null
}) {
  const leftOut = leftOutWords(turn.reply?.read.unused ?? [])
  return (
    <p className="bg-primary text-primary-foreground bubble-in ml-auto w-fit max-w-[82%] rounded-[22px] rounded-br-[6px] px-[16px] py-[10px] text-[17px] leading-snug break-words">
      {piecesOf(turn).map(({ text, part, learnable }, at) => {
        if (learnable && word)
          return (
            <button
              key={at}
              type="button"
              aria-label={`${text}, dire ce que c’est`}
              onClick={word.onLearn}
              className="touch-hitbox focus-visible:ring-primary-foreground/85 active:bg-primary-foreground/35 md:hover:bg-primary-foreground/30 my-[1px] inline-block max-w-full rounded-[8px] border border-dashed border-current px-[7px] py-[1px] text-left align-baseline font-semibold outline-none focus-visible:ring-3"
            >
              <s>{text}</s>
            </button>
          )
        if (part === 'unused')
          return (
            <s key={at} className="opacity-75">
              {text}
            </s>
          )
        if (!part || !word) return text
        const picked = word.picked === part
        return (
          <button
            key={at}
            type="button"
            aria-pressed={picked}
            aria-label={`${text}, changer`}
            onClick={() => word.onPick(part)}
            className={cn(
              'touch-hitbox focus-visible:ring-primary-foreground/85 my-[1px] inline-block max-w-full rounded-[8px] px-[7px] py-[1px] text-left align-baseline font-semibold outline-none focus-visible:ring-3',
              picked
                ? 'bg-primary-foreground text-primary'
                : 'bg-primary-foreground/20 active:bg-primary-foreground/35 md:hover:bg-primary-foreground/30',
            )}
          >
            {text}
          </button>
        )
      })}
      {leftOut && <span className="sr-only">. {leftOut}.</span>}
    </p>
  )
}
