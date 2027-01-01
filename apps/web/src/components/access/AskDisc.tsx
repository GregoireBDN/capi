import { IconDisc } from '@capi/ui'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { useModules } from '#/lib/modules'
import { AskSheet } from './AskSheet'
import type { Asking } from './AskSheet'
import { askModule } from '@capi/shared/ask-phrases'
import type { AskContext, AskPhraseId } from '@capi/shared/ask-phrases'
import { useConnectedAssistants } from './use-connected'

/**
 * « Demander à l’IA » as a pale violet ✳ at the end of the page's title
 * (Bilan, #1900; a row of the page before). It opens the page's question.
 * Shown like `AskButton`: the « Assistant IA » module and the phrase's
 * module on, an assistant connected.
 */
export function AskDisc({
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
      <button
        type="button"
        aria-label="Demander à l’IA"
        title="Demander à l’IA"
        className="focus-visible:ring-ring/50 touch-hitbox rounded-full outline-none focus-visible:ring-[3px]"
        onClick={() => setAsking({ phrase, context })}
      >
        <IconDisc color="var(--chart-7)" tone="tint" size="lg">
          <SparklesIcon />
        </IconDisc>
      </button>
      <AskSheet
        asking={asking}
        assistants={assistants}
        onClose={() => setAsking(null)}
      />
    </>
  )
}
