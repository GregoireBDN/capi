import { CheckIcon } from 'lucide-react'
import { unbroken } from '@capi/shared/conversation'
import type { LearntWord } from '@capi/shared/own-words'

/**
 * « Retenu : « la salle » » (#1712), at the foot of the answer it changed:
 * its title says what the word is.
 */
export function Learnt({
  learnt,
  onUndo,
}: {
  learnt: LearntWord
  /** Left out once another question was asked: it is in the settings. */
  onUndo?: () => void
}) {
  return (
    <div
      role="status"
      className="bg-primary/10 mt-[14px] flex min-h-[44px] items-center gap-[8px] rounded-[14px] py-[4px] pr-[4px] pl-[12px] text-[15px]"
    >
      <CheckIcon aria-hidden className="text-primary size-[18px] shrink-0" />
      <span className="min-w-0 flex-1 break-words">
        {unbroken(`Retenu : « ${learnt.word} »`)}
        <span className="sr-only">, {learnt.name}</span>
      </span>
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="text-primary touch-hitbox focus-visible:ring-ring/85 relative min-h-[36px] shrink-0 rounded-[12px] px-[10px] font-semibold outline-none focus-visible:ring-3"
        >
          Annuler
        </button>
      )}
    </div>
  )
}
