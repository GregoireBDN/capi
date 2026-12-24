import { IconDisc, OptionRow } from '@capi/ui'
import { CalendarDaysIcon, CalendarRangeIcon, WalletIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Rhythm } from '@capi/shared/new-subscription'

export const RHYTHM_LABELS: Record<Rhythm, string> = {
  monthly: 'Chaque mois',
  weekly: 'Chaque semaine',
  prepaid: 'Payé d’avance',
}

const RHYTHM_ICONS: Record<Rhythm, LucideIcon> = {
  monthly: CalendarDaysIcon,
  weekly: CalendarRangeIcon,
  prepaid: WalletIcon,
}

const RHYTHMS: readonly Rhythm[] = ['monthly', 'weekly', 'prepaid']

/**
 * How a subscription is paid (#1263): every month, every week, or upfront
 * for a term (`prepaid`, left out of a plan change). A row each.
 */
export function RhythmList({
  value,
  onPick,
  prepaid = true,
}: {
  value: Rhythm
  onPick: (value: Rhythm) => void
  prepaid?: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Rythme"
      className="card-surface rounded-card overflow-hidden py-1.5"
    >
      {RHYTHMS.filter((one) => prepaid || one !== 'prepaid').map((rhythm) => {
        const Icon = RHYTHM_ICONS[rhythm]
        return (
          <OptionRow
            key={rhythm}
            tone="tint"
            selected={rhythm === value}
            leading={
              <IconDisc color="var(--chart-4)" tone="tint" size="lg">
                <Icon />
              </IconDisc>
            }
            label={RHYTHM_LABELS[rhythm]}
            onClick={() => onPick(rhythm)}
          />
        )
      })}
    </div>
  )
}
