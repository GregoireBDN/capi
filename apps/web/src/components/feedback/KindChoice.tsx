import { BugIcon, CircleHelpIcon, LightbulbIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import type { FeedbackKind } from '@capi/shared/feedback'
import { cn } from '@capi/ui'

const LOOK: Record<FeedbackKind, { icon: LucideIcon; tone: string }> = {
  bug: { icon: BugIcon, tone: 'text-chart-2' },
  lost: { icon: CircleHelpIcon, tone: 'text-chart-4' },
  idea: { icon: LightbulbIcon, tone: 'text-chart-3' },
}
const KINDS = Object.keys(FEEDBACK_KINDS) as FeedbackKind[]

/** What it is about: three keys, the chosen one blue. */
export function KindChoice({
  value,
  onChange,
  inRow,
}: {
  value: FeedbackKind
  onChange: (kind: FeedbackKind) => void
  /** Side by side, under a wide picture. */
  inRow: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Quel genre de retour"
      className={cn('flex min-w-0 flex-1 gap-2', !inRow && 'flex-col')}
    >
      {KINDS.map((kind) => {
        const { icon: Icon, tone } = LOOK[kind]
        const picked = value === kind
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={picked}
            onClick={() => onChange(kind)}
            className={cn(
              'focus-visible:ring-ring/50 flex min-h-11 flex-1 items-center gap-2 rounded-2xl px-3 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] max-[360px]:gap-1.5 max-[360px]:px-2.5 [&_svg]:size-4.5 [&_svg]:shrink-0',
              inRow && 'justify-center',
              picked ? 'bg-primary text-primary-foreground' : 'card-surface',
            )}
          >
            <Icon aria-hidden className={picked ? undefined : tone} />
            {FEEDBACK_KINDS[kind]}
          </button>
        )
      })}
    </div>
  )
}
