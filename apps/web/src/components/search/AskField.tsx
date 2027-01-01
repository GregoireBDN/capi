import type { ComponentProps, RefObject } from 'react'
import { ArrowUpIcon, MessageCirclePlusIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { ASK_CAPI, ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { NEW_CONVERSATION } from '@capi/shared/conversation'
import { GiveKey } from './GiveKey'
import { MicKey } from './MicKey'
import type { Dictation } from './use-dictation'

/** What the field says before a word, here and on the dashboard. */

const SAYS: Record<Dictation['state'], string> = {
  ready: ASK_CAPI,
  getting: 'La voix s’installe…',
  listening: 'Je vous écoute…',
}

/** The white pill, the panel's field and the dashboard's way to it. */
export const ASK_PILL =
  'card-surface flex h-[56px] w-full items-center gap-[12px] rounded-full pl-[18px] text-[17px]'

/**
 * The one field of the panel (#1670): what is typed searches as it goes,
 * the arrow asks, the paperclip gives a file (#1676). The words are never
 * kept. Once a conversation has begun, the disc before it starts another; on
 * a computer that understands French
 * by itself, a microphone writes what is said (the owner, 2026-12-29).
 */
export function AskField({
  ref,
  onAsk,
  onRestart,
  onGive,
  dictation = null,
  ...props
}: ComponentProps<'input'> & {
  ref: RefObject<HTMLInputElement | null>
  onAsk: () => void
  /** Left out when there is no conversation to leave. */
  onRestart?: () => void
  onGive: (files: File[]) => void
  /** Null where the sound would leave the device: no microphone. */
  dictation?: Dictation | null
}) {
  return (
    <div className="flex items-center gap-[10px]">
      {onRestart && (
        <button
          type="button"
          aria-label={NEW_CONVERSATION}
          aria-keyshortcuts="Meta+K Control+K"
          title={NEW_CONVERSATION}
          onClick={onRestart}
          className="card-surface text-primary animate-in zoom-in-50 fade-in focus-visible:ring-ring/85 grid size-[56px] shrink-0 cursor-pointer place-items-center rounded-full transition-[scale] duration-200 outline-none focus-visible:ring-3 active:scale-94 motion-reduce:animate-none"
        >
          <MessageCirclePlusIcon aria-hidden className="size-6" />
        </button>
      )}
      <div
        className={cn(
          ASK_PILL,
          'has-[input[type=text]:focus]:field-focus min-w-0 flex-1 gap-[6px] px-[8px]',
        )}
      >
        <GiveKey onGive={onGive} />
        <input
          ref={ref}
          type="text"
          placeholder={SAYS[dictation?.state ?? 'ready']}
          maxLength={ASSISTANT_QUESTION_MAX}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none"
          {...props}
        />
        {dictation && <MicKey {...dictation} />}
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
    </div>
  )
}
