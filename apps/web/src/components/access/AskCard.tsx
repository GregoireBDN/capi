import { IconDisc, ItemRow } from '@capi/ui'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import type { Asking } from './AskSheet'
import { askModule } from '@capi/shared/ask-phrases'
import type { AskContext, AskPhraseId } from '@capi/shared/ask-phrases'
import { useConnectedAssistants } from './use-connected'

/**
 * « Demander à l’IA » as a row of the page (Bilan): a white card like the
 * rows around it, a pale violet disc, the app's (#1550; the dark card of
 * 2026-12-18 stood out of the page). It opens the page's question. Shown
 * like `AskButton`: the « Assistant IA » module and the phrases' module on,
 * an assistant connected.
 */
export function AskCard({
  phrase,
  context,
}: {
  phrase: AskPhraseId
  context?: AskContext
}) {
  const isOn = useModules()
  const assistants = useConnectedAssistants()
  const [asking, setAsking] = useState<Asking | null>(null)
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (assistants.length === 0) return null
  return (
    <>
      <ItemRow
        variant="card"
        leading={
          <IconDisc color="var(--chart-7)" tone="tint" size="lg">
            <SparklesIcon />
          </IconDisc>
        }
        title="Demander à l’IA"
        onClick={() => setAsking({ phrase, context })}
      />
      <AskSheet
        asking={asking}
        assistants={assistants}
        onClose={() => setAsking(null)}
      />
    </>
  )
}
