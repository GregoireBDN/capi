import { cn } from '@capi/ui'
import { VERDICTS } from '@capi/shared/usage-reading'
import type { Verdict } from '@capi/shared/usage-reading'
import {
  CheckIcon,
  CircleDashedIcon,
  EyeIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

/** « 6/10 »: the count strong, the group beside it, never a %. */
export function Of({ n, of }: { n: number; of: number }) {
  return (
    <span className="whitespace-nowrap">
      {n}
      <span className="text-muted-foreground">
        <span aria-hidden>/</span>
        <span className="sr-only"> sur </span>
        {of}
      </span>
    </span>
  )
}

const LOOK: Record<Verdict, { tone: string; icon: ReactNode }> = {
  good: {
    tone: 'bg-done/15 text-[color-mix(in_oklab,var(--done)_70%,var(--foreground))]',
    icon: <CheckIcon />,
  },
  watch: {
    tone: 'bg-warning/30 text-warning-foreground dark:text-warning',
    icon: <EyeIcon />,
  },
  stuck: {
    tone: 'bg-chart-2/16 text-[color-mix(in_oklab,var(--chart-2)_72%,var(--foreground))]',
    icon: <TriangleAlertIcon />,
  },
  early: {
    tone: 'bg-glass-fill text-muted-foreground',
    icon: <CircleDashedIcon />,
  },
}

/** The verdict in a word and its icon, never a colour alone. */
export function VerdictPill({
  id,
  className,
}: {
  id: Verdict
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] leading-tight font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:stroke-[2.6]',
        LOOK[id].tone,
        className,
      )}
    >
      {LOOK[id].icon}
      {VERDICTS[id]}
    </span>
  )
}
