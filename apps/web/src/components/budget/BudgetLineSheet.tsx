import {
  NavTile,
  NavTiles,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ListIcon, PencilIcon, PlusIcon } from 'lucide-react'
import type { BudgetLineDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'

/**
 * A budget line's actions, opened by tapping its row (2026-12-15: the two
 * buttons left the cards): add an expense in its category, change its
 * target, see its operations of the month. Three tiles in a bottom sheet,
 * like the tab bar's « + ».
 */
export function BudgetLineSheet({
  month,
  item,
  onOpenChange,
  onAdd,
  onEdit,
}: {
  month: string
  item: BudgetLineDto | null
  onOpenChange: (open: boolean) => void
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
}) {
  const close = (then: (line: BudgetLineDto) => void) => () => {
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
          Ce que vous voulez faire de ce budget.
        </SheetDescription>
        {item && (
          <NavTiles className="grid-cols-3 gap-2.5 px-4 sm:grid-cols-3">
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
            <NavTile
              asChild
              icon={<PencilIcon />}
              label="Budget"
              tone="violet"
              className="min-h-[96px] px-1.5"
            >
              <button
                type="button"
                aria-label={`Modifier le budget ${item.name}`}
                onClick={close(onEdit)}
              />
            </NavTile>
            <NavTile
              asChild
              icon={<ListIcon />}
              label="Opérations"
              tone="green"
              className="min-h-[96px] px-1.5"
            >
              <Link
                to={ROUTES.transactions}
                search={{ month, category: item.categoryId, kind: 'expense' }}
                aria-label={`Opérations ${item.name}`}
              />
            </NavTile>
          </NavTiles>
        )}
      </SheetContent>
    </Sheet>
  )
}
