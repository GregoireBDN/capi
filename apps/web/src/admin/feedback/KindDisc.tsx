import { cn } from '@capi/ui'
import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import type { FeedbackKind } from '@capi/shared/feedback'
import {
  BugIcon,
  CircleHelpIcon,
  LightbulbIcon,
  ThumbsDownIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const LOOK: Record<FeedbackKind, { icon: LucideIcon; fill: string }> = {
  bug: { icon: BugIcon, fill: 'bg-chart-2' },
  lost: { icon: CircleHelpIcon, fill: 'bg-chart-4' },
  idea: { icon: LightbulbIcon, fill: 'bg-chart-3' },
  answer: { icon: ThumbsDownIcon, fill: 'bg-chart-1' },
}

/** « Ça bugue », « Pas clair », « Une idée », « Ça répond à côté », as the tester chose it. */
export function KindDisc({ kind }: { kind: FeedbackKind }) {
  const { icon: Icon, fill } = LOOK[kind]
  return (
    <span
      role="img"
      aria-label={FEEDBACK_KINDS[kind]}
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full text-white [&_svg]:size-3.5',
        fill,
      )}
    >
      <Icon aria-hidden />
    </span>
  )
}
