import {
  CategoryIcon,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  ListIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
} from 'lucide-react'
import { cloneElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { BudgetHistoryCellDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { LineMonths } from './LineMonths'

/** What a line's sheet needs: its name and category. */
interface SheetLine {
  name: string
  categoryId: string
  color?: string | null
  icon?: string | null
}

/** The words of each kind of line. */
const KIND = {
  expense: {
    edit: 'Budget',
    editLabel: 'Modifier le budget',
    operations: 'Opérations',
    what: 'ce budget',
  },
  income: {
    edit: 'Prévu',
    editLabel: 'Modifier le revenu prévu',
    operations: 'Revenus',
    what: 'ce revenu',
  },
} as const

/**
 * A budget line's actions, opened by tapping its row (2026-12-15: the
 * buttons left the cards): its last months (`LineMonths`), then three
 * pills: add an expense in its category, change its target, see its
 * operations of the month (the owner's « B · Ce mois, puis un mois par
 * ligne », 2026-12-15). A planned income has no « Dépense » pill.
 */
export function BudgetLineSheet<T extends SheetLine>({
  month,
  item,
  kind = 'expense',
  onOpenChange,
  onAdd,
  onEdit,
  months,
  track,
}: {
  month: string
  item: T | null
  kind?: 'expense' | 'income'
  onOpenChange: (open: boolean) => void
  onAdd?: (item: T) => void
  onEdit: (item: T) => void
  /** The line's last months, shown under the tiles. */
  months?: readonly BudgetHistoryCellDto[]
  /** « Suivre pendant le mois »: the pin of the bar, when the line has one. */
  track?: { on: boolean; pending: boolean; onToggle: () => void }
}) {
  const words = KIND[kind]
  const close = (then: (line: T) => void) => () => {
    if (!item) return
    onOpenChange(false)
    then(item)
  }
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar
          title={
            <span className="flex min-w-0 items-center gap-2.5">
              {item && (
                <CategoryIcon
                  icon={item.icon ?? null}
                  color={item.color ?? null}
                />
              )}
              <span className="truncate">{item?.name ?? 'Budget'}</span>
            </span>
          }
          action={
            track && (
              <SheetBarAction
                label={
                  track.on
                    ? 'Ne plus suivre pendant le mois'
                    : 'Suivre pendant le mois'
                }
                aria-pressed={track.on}
                variant={track.on ? 'primary' : 'secondary'}
                loading={track.pending}
                icon={
                  track.on ? (
                    <PinIcon aria-hidden />
                  ) : (
                    <PinOffIcon aria-hidden />
                  )
                }
                onClick={track.onToggle}
              />
            )
          }
        />
        <SheetDescription className="sr-only">
          Ce que vous voulez faire de {words.what}.
        </SheetDescription>
        {item && months && (
          <LineMonths months={months} color={item.color ?? null} />
        )}
        {item && (
          <div className="flex justify-around gap-2 px-4 pt-5">
            {onAdd && (
              <RoundAction
                icon={<PlusIcon />}
                label="Dépense"
                color="var(--chart-1)"
              >
                <button
                  type="button"
                  aria-label={`Ajouter une dépense ${item.name}`}
                  onClick={close(onAdd)}
                />
              </RoundAction>
            )}
            <RoundAction
              icon={<PencilIcon />}
              label={words.edit}
              color="var(--chart-7)"
            >
              <button
                type="button"
                aria-label={`${words.editLabel} ${item.name}`}
                onClick={close(onEdit)}
              />
            </RoundAction>
            <RoundAction
              icon={<ListIcon />}
              label={words.operations}
              color="var(--chart-3)"
            >
              <Link
                to={ROUTES.transactions}
                search={{ month, category: item.categoryId, kind }}
                aria-label={`${words.operations} ${item.name}`}
              />
            </RoundAction>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

/**
 * One action of the sheet: a coloured disc with its icon and a word under
 * it, like the tab bar's « + » (the owner's « E », 2026-12-15). The child
 * (a button or a link) is the whole target.
 */
function RoundAction({
  icon,
  label,
  color,
  children,
}: {
  icon: ReactNode
  label: string
  color: string
  children: ReactElement<{ className?: string; children?: ReactNode }>
}) {
  return cloneElement(children, {
    className:
      'focus-visible:ring-ring/50 flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl py-1 text-sm font-semibold outline-none focus-visible:ring-[3px] transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
    children: (
      <>
        <span
          aria-hidden
          className="grid size-14 place-items-center rounded-full text-white shadow-[0_8px_18px_-10px_currentColor] [&_svg]:size-6"
          style={{ background: color }}
        >
          {icon}
        </span>
        <span className="max-w-full truncate max-[360px]:text-xs">{label}</span>
      </>
    ),
  })
}
