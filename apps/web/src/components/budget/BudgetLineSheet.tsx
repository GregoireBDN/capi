import {
  CategoryIcon,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ListIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { cloneElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { BudgetHistoryCellDto, BudgetLineDto } from '#/api/types.gen'
import { HalfSheetContent } from '#/components/sheets'
import { ROUTES } from '#/lib/routes'
import { LineMonths } from './LineMonths'
import { TrackChip } from './TrackChip'

/**
 * A budget line's actions, opened by tapping its row (2026-12-15: the
 * buttons left the cards): its last months (`LineMonths`), then three
 * pills: add an expense in its category, change its target, see its
 * operations of the month (the owner's « B · Ce mois, puis un mois par
 * ligne », 2026-12-15). A planned income opens its form at once (#1265).
 */
export function BudgetLineSheet({
  month,
  item,
  onOpenChange,
  onAdd,
  onEdit,
  months,
  track,
}: {
  month: string
  item: BudgetLineDto | null
  onOpenChange: (open: boolean) => void
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
  /** The line's last months, shown under the tiles. */
  months?: readonly BudgetHistoryCellDto[]
  /** « Suivre », beside the month's figure, when the line has one. */
  track?: { on: boolean; pending: boolean; onToggle: () => void }
}) {
  const isMobile = useIsMobile()
  const close = (then: (line: BudgetLineDto) => void) => () => {
    if (!item) return
    onOpenChange(false)
    then(item)
  }
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <HalfSheetContent isMobile={isMobile}>
        <SheetBar
          title={
            <span className="flex min-w-0 items-center gap-3">
              {item && (
                <CategoryIcon
                  icon={item.icon}
                  color={item.color}
                  className="size-[34px] rounded-[10px] [&_svg]:size-[18px]"
                />
              )}
              <span className="line-clamp-2 min-w-0">
                {item?.name ?? 'Budget'}
              </span>
            </span>
          }
        />
        <SheetDescription className="sr-only">
          Ce que vous voulez faire de ce budget.
        </SheetDescription>
        {item && months && (
          <LineMonths
            months={months}
            color={item.color ?? null}
            chip={
              track && (
                <TrackChip
                  on={track.on}
                  pending={track.pending}
                  onToggle={track.onToggle}
                />
              )
            }
          />
        )}
        {item && (
          <div className="flex justify-around gap-2 px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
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
            <RoundAction
              icon={<PencilIcon />}
              label="Budget"
              color="var(--chart-7)"
            >
              <button
                type="button"
                aria-label={`Modifier le budget ${item.name}`}
                onClick={close(onEdit)}
              />
            </RoundAction>
            <RoundAction
              icon={<ListIcon />}
              label="Opérations"
              color="var(--chart-3)"
            >
              <Link
                to={ROUTES.transactions}
                search={{ month, category: item.categoryId, kind: 'expense' }}
                aria-label={`Opérations ${item.name}`}
              />
            </RoundAction>
          </div>
        )}
      </HalfSheetContent>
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
