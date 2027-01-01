import { useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import { unbroken } from '@capi/shared/conversation'
import { entryWords, openWords, saveEntry } from '@capi/shared/prepared-entry'
import type { AssistantPreparedDto } from '#/api/types.gen'
import {
  afterBudgetsChanged,
  budgetErrorMessage,
  saveBudget,
} from '#/components/budget'
import {
  afterEnvelopesChanged,
  createEnvelope,
  EnvelopeAvatar,
  envelopeErrorMessage,
  moveEnvelopeMoney,
} from '#/components/envelopes'

/** Saves what a card shows, once however many times it is tapped. */
function useSaveEntry(
  entry: AssistantPreparedDto,
  onSaved: (page: string) => void,
) {
  const queryClient = useQueryClient()
  const sending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function save() {
    if (sending.current) return
    sending.current = true
    setSaving(true)
    setFailure(null)
    try {
      const page = await saveEntry(entry, {
        budget: ({ categoryId, month, cents }) =>
          saveBudget(categoryId, month, cents),
        envelope: createEnvelope,
        move: moveEnvelopeMoney,
      })
      void (entry.kind === 'budget'
        ? afterBudgetsChanged(queryClient)
        : afterEnvelopesChanged(queryClient))
      onSaved(page)
    } catch (error) {
      setFailure(
        entry.kind === 'budget'
          ? budgetErrorMessage(error)
          : envelopeErrorMessage(error),
      )
    }
    sending.current = false
    setSaving(false)
  }
  return { save, saving, failure }
}

/**
 * A budget, an envelope or money put aside, as it will be (#1675): nothing
 * is written before its key is tapped. What is said next corrects it, in a
 * card of its own; the key goes with the newest.
 */
export function PreparedCard({
  entry,
  mark,
  savedOn,
  replaced,
  onSaved,
  onOpen,
}: {
  entry: AssistantPreparedDto
  /** The category's or the envelope's own; a new one has none yet. */
  mark?: ReactNode
  savedOn?: string
  replaced: boolean
  onSaved: (page: string) => void
  onOpen: (page: string) => void
}) {
  const { save, saving, failure } = useSaveEntry(entry, onSaved)
  const words = entryWords(entry)
  return (
    <>
      <div className="flex items-center gap-[12px]">
        {entry.kind === 'envelope' ? (
          <EnvelopeAvatar
            envelope={entry}
            className="size-[44px] [&_svg]:size-[20px]"
          />
        ) : (
          mark && (
            <span
              aria-hidden
              className="grid size-[44px] shrink-0 place-items-center *:size-[44px]"
            >
              {mark}
            </span>
          )
        )}
        <span className="min-w-0">
          <span className="block text-[17px] leading-snug font-semibold break-words">
            {unbroken(entry.name)}
          </span>
          <span className="text-muted-foreground block text-[14px]">
            {words.kind}
          </span>
        </span>
      </div>
      {words.figure && (
        <p className="font-figure mt-[14px] text-[min(44px,14cqi)] leading-none whitespace-nowrap">
          {words.figure}
        </p>
      )}
      {words.under && (
        <p className="text-muted-foreground mt-[6px] text-[15px] break-words">
          {words.under}
        </p>
      )}
      {failure && (
        <p role="alert" className="text-destructive mt-[12px] text-[15px]">
          {failure}
        </p>
      )}
      {savedOn !== undefined ? (
        <Saved
          words={words.done}
          name={openWords(savedOn)}
          onOpen={() => onOpen(savedOn)}
        />
      ) : (
        !replaced && (
          <button
            type="button"
            onClick={() => void save()}
            aria-disabled={saving}
            className={cn(
              'key-primary focus-visible:ring-ring/85 mt-[16px] flex min-h-[48px] w-full items-center justify-center rounded-full px-[16px] text-[16px] font-semibold outline-none focus-visible:ring-3',
              saving && 'opacity-60',
            )}
          >
            {words.key}
          </button>
        )
      )}
    </>
  )
}

/** In the key's place, as high as it was: nothing moves. */
function Saved({
  words,
  name,
  onOpen,
}: {
  words: string
  name: string
  onOpen: () => void
}) {
  return (
    <div
      role="status"
      className="bg-primary/10 mt-[16px] flex min-h-[48px] items-center gap-[8px] rounded-full pr-[6px] pl-[16px] text-[16px]"
    >
      <CheckIcon aria-hidden className="text-primary size-[18px] shrink-0" />
      <span className="min-w-0 flex-1">{words}</span>
      <button
        type="button"
        aria-label={name}
        onClick={onOpen}
        className="text-primary touch-hitbox focus-visible:ring-ring/85 relative min-h-[36px] shrink-0 rounded-full px-[10px] font-semibold outline-none focus-visible:ring-3"
      >
        Ouvrir
      </button>
    </div>
  )
}
