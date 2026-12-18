import { Button, cn } from '@capi/ui'
import { ChevronRightIcon, SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import { askModule } from './ask-phrases'
import type { AskContext, AskPhraseId } from './ask-phrases'
import { useConnectedAssistants } from './use-connected'

/**
 * A page's small « ✳ Demander » (#1059: Bilan du mois, a PDF Capi can't
 * read, Placements): the page's question in the connected assistant. Only
 * while the « Assistant IA » module and the phrase's module are on and an
 * assistant is connected; the question carries the page's month at most.
 */
export function AskButton({
  phrase,
  context,
  className,
  fallback = null,
  compact = false,
  pill = false,
}: {
  phrase: AskPhraseId
  context?: AskContext
  className?: string
  /** The ✳ alone (a card's narrow header), named for screen readers. */
  compact?: boolean
  /** « Demander à l’IA › », the small « Voir › » pill of section titles
   * (Bilan's title row, the owner 2026-12-18: the ✳ alone said nothing). */
  pill?: boolean
  /** Shown instead while no assistant is connected (the modules on). */
  fallback?: ReactNode
}) {
  const isOn = useModules()
  const assistants = useConnectedAssistants()
  const [open, setOpen] = useState(false)
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (assistants.length === 0) return fallback

  const sheet = (
    <AskSheet
      asking={open ? { phrase, context } : null}
      assistants={assistants}
      onClose={() => setOpen(false)}
    />
  )
  if (pill) {
    return (
      <>
        <button
          type="button"
          className={cn(TITLE_PILL, className)}
          onClick={() => setOpen(true)}
        >
          <span>
            Demander
            <span className="max-[359px]:sr-only"> à l’IA</span>
          </span>
          <ChevronRightIcon aria-hidden className="size-3.5" />
        </button>
        {sheet}
      </>
    )
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        outline
        className={cn(
          'shrink-0 rounded-full whitespace-nowrap',
          className ?? 'touch-hitbox',
        )}
        onClick={() => setOpen(true)}
        {...(compact
          ? { iconOnly: true, 'aria-label': 'Demander à l’IA' }
          : { iconStart: <SparklesIcon /> })}
      >
        {compact ? <SparklesIcon /> : 'Demander'}
      </Button>
      {sheet}
    </>
  )
}

/** The dashboard's « Voir › » pill (`ElementTitle`), as a button. */
export const TITLE_PILL =
  'bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 touch-hitbox relative inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px]'
