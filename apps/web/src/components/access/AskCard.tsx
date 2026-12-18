import { cn } from '@capi/ui'
import { ChevronRightIcon, MessageCircleIcon } from 'lucide-react'
import { useState } from 'react'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import type { Asking } from './AskSheet'
import { askModule } from './ask-phrases'
import type { AskContext, AskPhraseId } from './ask-phrases'
import { useConnectedAssistants } from './use-connected'

/**
 * « Demander à l’IA » as a card (owner's « C · Pleine largeur »,
 * 2026-12-18, Bilan): dark, a violet speech bubble, its title opening the
 * page's question, then ready questions to touch, each opening the same
 * sheet with its own phrase. Shown like `AskButton`: the « Assistant IA »
 * module and the phrases' module on, an assistant connected.
 */
export function AskCard({
  phrase,
  more,
  context,
  title,
}: {
  phrase: AskPhraseId
  /** The ready questions, as chips. */
  more: readonly { phrase: AskPhraseId; label: string }[]
  context?: AskContext
  title?: string
}) {
  const isOn = useModules()
  const assistants = useConnectedAssistants()
  const [asking, setAsking] = useState<Asking | null>(null)
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (assistants.length === 0) return null
  return (
    <section
      aria-label="Demander à l’IA"
      className="rounded-card bg-[#1b1d2a] p-3 text-white dark:bg-[#251f3f] shadow-[var(--glass-shadow-md)] ring-1 ring-white/10"
    >
      <button
        type="button"
        onClick={() => setAsking({ phrase, context })}
        className="focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-left outline-none focus-visible:ring-[3px]"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(140deg,#4f46e5,#8b5cf6_60%,#a855f7)] [&_svg]:size-[1.1rem]">
          <MessageCircleIcon aria-hidden />
        </span>
        <span className="flex-1 font-semibold">
          {title ?? 'Demander à l’IA'}
        </span>
        <ChevronRightIcon aria-hidden className="size-5 opacity-70" />
      </button>
      <div className="mt-2 flex flex-wrap gap-2 px-1">
        {more.map((item) => (
          <button
            key={item.phrase}
            type="button"
            onClick={() => setAsking({ phrase: item.phrase, context })}
            className={cn(
              'focus-visible:ring-ring/50 touch-hitbox relative rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold outline-none hover:bg-white/25 focus-visible:ring-[3px]',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <AskSheet
        asking={asking}
        assistants={assistants}
        onClose={() => setAsking(null)}
      />
    </section>
  )
}
