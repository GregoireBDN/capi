import {
  Button,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import type { BudgetHistoryCellDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { LineMonths } from './LineMonths'

/** What a line's sheet needs: its name and category. */
interface SheetLine {
  name: string
  categoryId: string
  color?: string | null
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
}: {
  month: string
  item: T | null
  kind?: 'expense' | 'income'
  onOpenChange: (open: boolean) => void
  onAdd?: (item: T) => void
  onEdit: (item: T) => void
  /** The line's last months, shown under the tiles. */
  months?: readonly BudgetHistoryCellDto[]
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
        <SheetBar title={item?.name ?? 'Budget'} />
        <SheetDescription className="sr-only">
          Ce que vous voulez faire de {words.what}.
        </SheetDescription>
        {item && months && (
          <LineMonths months={months} color={item.color ?? null} />
        )}
        {item && (
          <div className="flex gap-2 px-4 pt-4 max-[360px]:gap-1.5">
            {onAdd && (
              <Button
                className="min-w-0 flex-1 px-1.5 text-sm whitespace-nowrap max-[360px]:px-1 max-[360px]:text-xs max-[360px]:[&_svg]:hidden"
                iconStart={<PlusIcon />}
                aria-label={`Ajouter une dépense ${item.name}`}
                onClick={close(onAdd)}
              >
                Dépense
              </Button>
            )}
            <Button
              className="min-w-0 flex-1 px-1.5 text-sm whitespace-nowrap max-[360px]:px-1 max-[360px]:text-xs max-[360px]:[&_svg]:hidden"
              variant="secondary"
              aria-label={`${words.editLabel} ${item.name}`}
              onClick={close(onEdit)}
            >
              {words.edit}
            </Button>
            <Button
              className="min-w-0 flex-1 px-1.5 text-sm whitespace-nowrap max-[360px]:px-1 max-[360px]:text-xs max-[360px]:[&_svg]:hidden"
              variant="secondary"
              asChild
            >
              <Link
                to={ROUTES.transactions}
                search={{ month, category: item.categoryId, kind }}
                aria-label={`${words.operations} ${item.name}`}
              >
                {words.operations}
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
