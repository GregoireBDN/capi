import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { RefreshCwIcon, SparklesIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { unfollowedQuery } from './queries'
import { dueRenewals, RenewalReminders } from './RenewalReminders'
import { SuggestionsSection } from './SuggestionsSection'
import { UnfollowedSection } from './UnfollowedSection'

type Panel = 'renew' | 'sort'

/**
 * What asks for a decision, out of the way (« C · Calme et clair »,
 * 2026-12-18): two pills under the total, « N à renouveler » (prepaid plans
 * to keep or cancel) and « N à trier » (new series and expenses not
 * followed). A tap unfolds that list right under them, a second tap folds
 * it; one at a time. No pill when there is nothing to do.
 */
export function TodoPills({
  items,
  suggestions,
  today,
  onEdit,
  onEnd,
  startOpen = false,
}: {
  /** Unfold the list to sort at first: nothing is confirmed yet. */
  startOpen?: boolean
  items: readonly RecurringItemDto[]
  suggestions: RecurringItemDto[]
  today: string
  onEdit: (item: RecurringItemDto) => void
  onEnd: (item: RecurringItemDto) => void
}) {
  const [open, setOpen] = useState<Panel | null>(startOpen ? 'sort' : null)
  const panelId = useId()
  const unfollowed = useQuery(unfollowedQuery).data?.length ?? 0
  const renewCount = dueRenewals(items).length
  const sortCount = suggestions.length + unfollowed
  if (renewCount === 0 && sortCount === 0) return null
  const toggle = (panel: Panel) =>
    setOpen((current) => (current === panel ? null : panel))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {renewCount > 0 && (
          <Pill
            open={open === 'renew'}
            controls={panelId}
            color="var(--chart-2)"
            icon={<RefreshCwIcon />}
            onClick={() => toggle('renew')}
          >
            {renewCount} à renouveler
          </Pill>
        )}
        {sortCount > 0 && (
          <Pill
            open={open === 'sort'}
            controls={panelId}
            color="var(--primary)"
            icon={<SparklesIcon />}
            onClick={() => toggle('sort')}
          >
            {sortCount} à trier
          </Pill>
        )}
      </div>
      <div id={panelId} className="space-y-6 empty:hidden">
        {open === 'renew' && (
          <RenewalReminders items={items} today={today} onEnd={onEnd} />
        )}
        {open === 'sort' && (
          <>
            {suggestions.length > 0 && (
              <SuggestionsSection suggestions={suggestions} onEdit={onEdit} />
            )}
            <UnfollowedSection today={today} />
          </>
        )}
      </div>
    </div>
  )
}

/** A full pill of its colour; open, it turns pale with the colour's text. */
function Pill({
  open,
  controls,
  color,
  icon,
  onClick,
  children,
}: {
  open: boolean
  controls: string
  color: string
  icon: ReactNode
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      style={
        open
          ? {
              background: `color-mix(in oklab, ${color} 16%, transparent)`,
              color,
            }
          : { background: color }
      }
      className={cn(
        'touch-hitbox focus-visible:ring-ring/50 flex min-h-[1.75rem] items-center gap-1.5 rounded-full px-3 text-[0.6875rem] font-bold whitespace-nowrap outline-none focus-visible:ring-[3px] active:scale-[0.97] motion-safe:transition-[transform,background-color] [&_svg]:size-[0.75rem]',
        !open && 'text-white',
      )}
    >
      <span aria-hidden="true" className="flex">
        {icon}
      </span>
      {children}
    </button>
  )
}
