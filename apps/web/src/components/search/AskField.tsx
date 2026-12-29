import type { ComponentProps, RefObject } from 'react'
import { ArrowUpIcon, SearchIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'

/** What the field says before a word, here and on the dashboard. */
export const ASK_CAPI = 'Demander à Capi'

/** The white pill, the panel's field and the dashboard's way to it. */
export const ASK_PILL =
  'card-surface flex h-[56px] w-full items-center gap-[12px] rounded-full pl-[18px] text-[17px]'

/**
 * The one field of the panel (#1670): what is typed searches as it goes,
 * the arrow asks. The words are never kept.
 */
export function AskField({
  ref,
  onAsk,
  ...props
}: ComponentProps<'input'> & {
  ref: RefObject<HTMLInputElement | null>
  onAsk: () => void
}) {
  return (
    <div className={cn(ASK_PILL, 'has-[input:focus]:field-focus pr-[8px]')}>
      <SearchIcon aria-hidden className="text-primary size-5 shrink-0" />
      <input
        ref={ref}
        type="text"
        placeholder={ASK_CAPI}
        maxLength={ASSISTANT_QUESTION_MAX}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none"
        {...props}
      />
      <button
        type="button"
        aria-label="Demander"
        title="Demander"
        onClick={onAsk}
        className="key-primary touch-hitbox focus-visible:ring-ring/85 relative grid size-[40px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-3"
      >
        <ArrowUpIcon aria-hidden className="size-5" />
      </button>
    </div>
  )
}
