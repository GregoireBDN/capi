import { CategoryIcon, cn } from '@capi/ui'
import { ChevronRightIcon, CircleHelpIcon } from 'lucide-react'
import { useState } from 'react'
import type { UnbudgetedSpendingDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { UnbudgetedSheet } from './UnbudgetedSheet'

interface UnbudgetedCardProps {
  month: string
  unbudgeted: UnbudgetedSpendingDto
  /** « Fixer un objectif »: its category is chosen next. */
  onAdd: () => void
}

/**
 * The month's expenses outside any budget as one row at the bottom of the
 * page (the owner's « C · Une seule rangée », 2026-12-15): « Hors budget »,
 * the first categories' icons stacked (two on a phone, three from 420px),
 * the total. A tap opens the list
 * (`UnbudgetedSheet`).
 */
export function UnbudgetedCard({
  month,
  unbudgeted,
  onAdd,
}: UnbudgetedCardProps) {
  const [open, setOpen] = useState(false)
  if (unbudgeted.top.length === 0) return null
  return (
    <section aria-label="Hors budget">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="card-surface focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl py-3 pr-3 pl-3 text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <span className="bg-glass-fill text-muted-foreground grid size-[32px] shrink-0 place-items-center rounded-full [&_svg]:size-[16px]">
          <CircleHelpIcon aria-hidden />
        </span>
        <span className="flex-1 text-sm font-semibold whitespace-nowrap">
          Hors budget
        </span>
        {/* The first categories, stacked: what the list holds at a glance. */}
        <span
          aria-hidden
          className="flex shrink-0 -space-x-1.5 max-[360px]:hidden"
        >
          {unbudgeted.top.slice(0, 3).map((row, at) => (
            <CategoryIcon
              key={row.categoryId ?? 'none'}
              icon={row.icon}
              color={row.color}
              fallback={row.categoryId ? undefined : CircleHelpIcon}
              size="sm"
              // Two on a phone, three with more room: the app's rule.
              className={cn(
                'ring-card rounded-full ring-2',
                at === 2 && 'max-[419px]:hidden',
              )}
            />
          ))}
        </span>
        <b className="shrink-0 text-sm font-bold whitespace-nowrap tabular-nums">
          {formatWholeEuros(unbudgeted.totalCents)}
        </b>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
      <UnbudgetedSheet
        open={open}
        onClose={() => setOpen(false)}
        month={month}
        unbudgeted={unbudgeted}
        onAdd={() => {
          setOpen(false)
          onAdd()
        }}
      />
    </section>
  )
}
