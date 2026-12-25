import { Button, cn } from '@capi/ui'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import { askModule } from '@capi/shared/ask-phrases'
import type { AskContext, AskPhraseId } from '@capi/shared/ask-phrases'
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
}: {
  phrase: AskPhraseId
  context?: AskContext
  className?: string
  /** The ✳ alone (a card's narrow header), named for screen readers. */
  compact?: boolean
  /** Shown instead while no assistant is connected (the modules on). */
  fallback?: ReactNode
}) {
  const isOn = useModules()
  const assistants = useConnectedAssistants()
  const [open, setOpen] = useState(false)
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (assistants.length === 0) return fallback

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
      <AskSheet
        asking={open ? { phrase, context } : null}
        assistants={assistants}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
