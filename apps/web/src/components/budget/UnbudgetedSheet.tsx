import {
  AnswerFigure,
  Button,
  CategoryIcon,
  SETTING_GROUP_CLASS,
  SETTING_ROW_CLASS,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, CircleHelpIcon, PlusIcon } from 'lucide-react'
import type { UnbudgetedSpendingDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { UNCATEGORIZED } from '@capi/shared/transaction-search'
import {
  FORM_SHEET_WHITE_KEY,
  FormSheetBody,
  HalfSheetContent,
} from '#/components/sheets'
import { ROUTES } from '#/lib/routes'

/**
 * The month's expenses outside any budget, a half panel (the app's « Liste
 * simple », #1556): the total as the big figure, then rows that all look
 * alike, in whole euros; a row opens its operations. One key under the list,
 * « Fixer un objectif » (#288), opens the choice of a category, when one
 * here can take a budget.
 */
export function UnbudgetedSheet({
  open,
  onClose,
  month,
  unbudgeted,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  month: string
  unbudgeted: UnbudgetedSpendingDto
  onAdd: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <HalfSheetContent isMobile={isMobile}>
        <SheetBar title="Hors budget" />
        <SheetDescription className="sr-only">
          Les dépenses du mois hors de tout budget.
        </SheetDescription>
        <FormSheetBody className="pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <AnswerFigure
            className="px-1.5"
            label="Dépensé sans budget"
            value={formatWholeEuros(unbudgeted.totalCents)}
          />
          <ul className={SETTING_GROUP_CLASS} aria-label="Dépenses hors budget">
            {unbudgeted.top.map((row) => (
              <li key={row.categoryId ?? 'none'}>
                <OutsideRow month={month} row={row} />
              </li>
            ))}
          </ul>
          {unbudgeted.top.some((row) => row.budgetable) && (
            <Button
              type="button"
              variant="secondary"
              onClick={onAdd}
              className={FORM_SHEET_WHITE_KEY}
            >
              <PlusIcon aria-hidden />
              Fixer un objectif
            </Button>
          )}
        </FormSheetBody>
      </HalfSheetContent>
    </Sheet>
  )
}

/** A category, what it spent, its operations a tap away. */
function OutsideRow({
  month,
  row,
}: {
  month: string
  row: UnbudgetedSpendingDto['top'][number]
}) {
  return (
    <Link
      to={ROUTES.transactions}
      search={{
        month,
        category: row.categoryId ?? UNCATEGORIZED,
        kind: 'expense',
      }}
      className={cn(
        SETTING_ROW_CLASS,
        'rounded-control mx-1.5 min-h-[56px] w-[calc(100%-0.75rem)] gap-2.5 px-1.5 text-[16px]',
      )}
    >
      <CategoryIcon
        icon={row.icon}
        color={row.color}
        fallback={row.categoryId ? undefined : CircleHelpIcon}
        // No disc on the narrowest phones: the name keeps its room.
        className="rounded-full max-[360px]:hidden"
      />
      <span className="min-w-0 flex-1 truncate font-medium">
        {row.name ?? 'Sans catégorie'}
      </span>
      <b className="shrink-0 font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(row.spentCents)}
      </b>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[18px] shrink-0"
      />
    </Link>
  )
}
