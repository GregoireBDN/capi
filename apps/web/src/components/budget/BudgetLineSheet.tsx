import {
  cn,
  NavTile,
  NavTiles,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ListIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/** What a line's sheet needs: its name and category. */
interface SheetLine {
  name: string
  categoryId: string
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
 * buttons left the cards): add an expense in its category, change its
 * target, see its operations of the month. Tiles in a bottom sheet, like
 * the tab bar's « + ». A planned income has no « Dépense » tile.
 */
export function BudgetLineSheet<T extends SheetLine>({
  month,
  item,
  kind = 'expense',
  onOpenChange,
  onAdd,
  onEdit,
}: {
  month: string
  item: T | null
  kind?: 'expense' | 'income'
  onOpenChange: (open: boolean) => void
  onAdd?: (item: T) => void
  onEdit: (item: T) => void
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
        {item && (
          <NavTiles
            className={cn(
              'gap-2.5 px-4',
              onAdd
                ? 'grid-cols-3 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-2',
            )}
          >
            {onAdd && (
              <NavTile
                asChild
                icon={<PlusIcon />}
                label="Dépense"
                tone="blue"
                className="min-h-[96px] px-1.5"
              >
                <button
                  type="button"
                  aria-label={`Ajouter une dépense ${item.name}`}
                  onClick={close(onAdd)}
                />
              </NavTile>
            )}
            <NavTile
              asChild
              icon={<PencilIcon />}
              label={words.edit}
              tone="violet"
              className="min-h-[96px] px-1.5"
            >
              <button
                type="button"
                aria-label={`${words.editLabel} ${item.name}`}
                onClick={close(onEdit)}
              />
            </NavTile>
            <NavTile
              asChild
              icon={<ListIcon />}
              label={words.operations}
              tone="green"
              className="min-h-[96px] px-1.5"
            >
              <Link
                to={ROUTES.transactions}
                search={{ month, category: item.categoryId, kind }}
                aria-label={`${words.operations} ${item.name}`}
              />
            </NavTile>
          </NavTiles>
        )}
      </SheetContent>
    </Sheet>
  )
}
