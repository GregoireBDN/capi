import {
  Button,
  CategoryIcon,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, CircleHelpIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import type { UnbudgetedSpendingDto } from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'

interface UnbudgetedCardProps {
  month: string
  unbudgeted: UnbudgetedSpendingDto
  onAdd: (categoryId: string) => void
}

/**
 * The month's expenses outside any budget as one row at the bottom of the
 * page (the owner's « C · Une seule rangée », 2026-12-15): « Hors budget »,
 * the first categories' icons stacked, the total. A tap opens the list in a
 * sheet: each row opens its expenses; a category that can take a budget
 * ends its row with one 44px « + » named « Fixer un objectif pour … » (#288).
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
        className="card-surface focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl py-3 pr-3 pl-2 text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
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
          {unbudgeted.top.slice(0, 3).map((row) => (
            <CategoryIcon
              key={row.categoryId ?? 'none'}
              icon={row.icon}
              color={row.color}
              fallback={row.categoryId ? undefined : CircleHelpIcon}
              size="sm"
              className="ring-card rounded-full ring-2"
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
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetBar
            title={`Hors budget · ${formatCents(unbudgeted.totalCents)}`}
          />
          <SheetDescription className="sr-only">
            Les dépenses du mois hors de tout budget.
          </SheetDescription>
          <div className="px-4">
            <ul className="space-y-1" aria-label="Dépenses hors budget">
              {unbudgeted.top.map((row) => {
                const name = row.name ?? 'Sans catégorie'
                return (
                  <li
                    key={row.categoryId ?? 'none'}
                    className="flex items-center gap-1 py-0.5"
                  >
                    <Link
                      to={ROUTES.transactions}
                      search={{
                        month,
                        category: row.categoryId ?? 'none',
                        kind: 'expense',
                      }}
                      // The row's height (44px): a target of its own.
                      className="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-sm hover:underline"
                    >
                      <CategoryIcon
                        icon={row.icon}
                        color={row.color}
                        fallback={row.categoryId ? undefined : CircleHelpIcon}
                        size="sm"
                      />
                      <span
                        className={row.name ? 'truncate' : 'truncate italic'}
                      >
                        {name}
                      </span>
                      <span className="ml-auto shrink-0 tabular-nums">
                        {formatCents(row.spentCents)}
                      </span>
                    </Link>
                    {row.budgetable && row.categoryId && (
                      <Button
                        variant="secondary"
                        ghost
                        iconOnly
                        aria-label={`Fixer un objectif pour ${name}`}
                        title="Fixer un objectif"
                        onClick={() => {
                          setOpen(false)
                          onAdd(row.categoryId!)
                        }}
                      >
                        <PlusIcon />
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  )
}
