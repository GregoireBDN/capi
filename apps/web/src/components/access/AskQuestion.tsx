import { cn } from '@capi/ui'
import { ArrowUpIcon } from 'lucide-react'
import { useState } from 'react'
import { askLabel, askModule } from '@capi/shared/ask-phrases'
import type { AskContext, AskPhraseId } from '@capi/shared/ask-phrases'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import { useConnectedOnceRead } from './use-connected'

/**
 * The page's question, ready to ask (Bilan, #1900, the owner's « Une question
 * toute prête », 2027-01-01, over a round ✳ he did not see): one white card
 * that reads as the question itself, and a blue « ↑ ». It opens the same
 * sheet as `AskButton`, under the same conditions.
 */
export function AskQuestion({
  phrase,
  context,
}: {
  phrase: AskPhraseId
  context?: AskContext
}) {
  const isOn = useModules()
  const assistants = useConnectedOnceRead()
  const [open, setOpen] = useState(false)
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (assistants?.length === 0) return null
  return (
    <>
      <button
        type="button"
        className={cn(
          'card-surface rounded-card hover:bg-muted/50 focus-visible:ring-ring/50 flex w-full items-center gap-3 py-[13px] pr-[13px] pl-[22px] text-left outline-none focus-visible:ring-[3px]',
          // Its place is kept while the assistants are read.
          !assistants && 'invisible',
        )}
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-xs leading-snug">
            Demander à l’IA
          </span>{' '}
          <span className="block text-sm leading-snug font-semibold text-pretty">
            {askLabel(phrase)}
          </span>
        </span>
        <span className="bg-primary text-primary-foreground grid size-[44px] shrink-0 place-items-center rounded-full">
          <ArrowUpIcon aria-hidden className="size-[22px]" strokeWidth={2.6} />
        </span>
      </button>
      <AskSheet
        asking={open ? { phrase, context } : null}
        assistants={assistants ?? []}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
