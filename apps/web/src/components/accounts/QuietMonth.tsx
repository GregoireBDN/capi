import { Card } from '@capi/ui'
import { quietMonth } from '@capi/shared/account-page'
import { SLEEPING_PIG } from '@capi/shared/sleeping-pig'
import type { PigTone } from '@capi/shared/sleeping-pig'

/** The pig's blues, read in light and in dark (the firm one goes lighter). */
const TONES: Record<PigTone, string> = {
  body: 'var(--primary)',
  firm: 'color-mix(in srgb, var(--primary) 60%, var(--foreground))',
  pale: 'color-mix(in srgb, var(--primary) 25%, var(--card))',
  floor: 'color-mix(in srgb, var(--primary) 14%, var(--card))',
  ink: 'var(--primary-foreground)',
}

/** The sleeping piggy bank, a drawing: the words beside it say it all. */
function SleepingPig({ className }: { className?: string }) {
  const { width, height, shapes } = SLEEPING_PIG
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes.map(({ d, line, tone, opacity }) => (
        <path
          key={d}
          d={d}
          fill={line ? 'none' : TONES[tone]}
          stroke={line ? TONES[tone] : undefined}
          strokeWidth={line}
          opacity={opacity}
        />
      ))}
    </svg>
  )
}

/** A month without any operation, « Décembre au calme » (#1903). */
export function QuietMonth({ month }: { month: string }) {
  return (
    <Card className="flex flex-row items-center gap-4 px-4 py-4 max-[360px]:gap-2.5 max-[360px]:px-3">
      <SleepingPig className="w-24 shrink-0 max-[360px]:w-18 md:w-36" />
      <div className="min-w-0">
        <p className="text-base leading-tight font-semibold">
          {quietMonth(month)}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">Aucune opération</p>
      </div>
    </Card>
  )
}
