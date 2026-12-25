import {
  ChevronRightIcon,
  ClipboardCheckIcon,
  FileUpIcon,
  PieChartIcon,
  PlaneIcon,
  TrendingUpIcon,
  UsersIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { SectionTitle } from '#/components/shared'
import { useModules } from '#/lib/modules'
import type { AssistantId } from '@capi/shared/assistants'
import { AskSheet } from './AskSheet'
import type { Asking } from './AskSheet'
import { askLabel, askModule, PAGE_PHRASES } from '@capi/shared/ask-phrases'
import type { AskPhraseId } from '@capi/shared/ask-phrases'

/** Each shortcut's icon and hue (a chart token). */
const LOOKS: Partial<Record<AskPhraseId, { icon: LucideIcon; tone: string }>> =
  {
    'month-review': { icon: ClipboardCheckIcon, tone: 'var(--chart-1)' },
    import: { icon: FileUpIcon, tone: 'var(--chart-4)' },
    spending: { icon: PieChartIcon, tone: 'var(--chart-2)' },
    pea: { icon: TrendingUpIcon, tone: 'var(--chart-7)' },
    trip: { icon: PlaneIcon, tone: 'var(--chart-3)' },
    owed: { icon: UsersIcon, tone: 'var(--chart-5)' },
  }

/**
 * « Demander à l'IA » on the Assistants page (#1059): ready questions, the
 * ones of switched-off modules hidden; a tap opens the connected assistant
 * with the question typed. Shown only while an assistant is connected; one
 * row each: a tinted icon, the words, › (the owner's « A · Liste »).
 */
export function AskPhrases({
  assistants,
}: {
  assistants: readonly AssistantId[]
}) {
  const isOn = useModules()
  const [asking, setAsking] = useState<Asking | null>(null)
  if (assistants.length === 0) return null
  const phrases = PAGE_PHRASES.filter((id) => {
    const module = askModule(id)
    return module === undefined || isOn(module)
  })
  if (phrases.length === 0) return null

  return (
    <section className="space-y-2" aria-labelledby="ask-ai">
      <SectionTitle id="ask-ai" title="Demander à l’IA" />
      <ul className="space-y-2">
        {phrases.map((id) => {
          const { icon: Icon, tone } = LOOKS[id]!
          return (
            <li key={id} className="card-surface rounded-card overflow-hidden">
              <button
                type="button"
                onClick={() => setAsking({ phrase: id })}
                className="hover:bg-muted/50 focus-visible:ring-ring/50 flex min-h-[60px] w-full items-center gap-3 px-3 text-left text-[16px] font-medium outline-none focus-visible:ring-3"
              >
                <span
                  aria-hidden
                  className="grid size-[36px] shrink-0 place-items-center rounded-[10px] [&>svg]:size-[18px]"
                  style={{
                    color: `color-mix(in oklab, ${tone} 78%, var(--foreground))`,
                    background: `color-mix(in oklab, ${tone} 14%, var(--card))`,
                  }}
                >
                  <Icon />
                </span>
                <span className="min-w-0 flex-1">{askLabel(id)}</span>
                <ChevronRightIcon
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0"
                />
              </button>
            </li>
          )
        })}
      </ul>
      <AskSheet
        asking={asking}
        assistants={assistants}
        onClose={() => setAsking(null)}
      />
    </section>
  )
}
