import {
  CategoryIcon,
  OptionRow,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { ListIcon, PencilIcon, PlusIcon } from 'lucide-react'
import type { BudgetLineDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'

/** A round tile of the primary colour holding an action's icon. */
function ActionIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]">
      {children}
    </span>
  )
}

/**
 * What a budget line opens (the owner's « B · Toucher la carte »,
 * 2026-12-12): one big target per card, no small button to miss. Its
 * sheet offers adding an expense in the category first, then its
 * operations of the month, then its target.
 */
export function BudgetLineSheet({
  month,
  line,
  onOpenChange,
  onAdd,
  onEdit,
}: {
  month: string
  /** The line chosen, or none (closed). */
  line: BudgetLineDto | null
  onOpenChange: (open: boolean) => void
  onAdd: (item: BudgetLineDto) => void
  onEdit: (item: BudgetLineDto) => void
}) {
  const navigate = useNavigate()
  const then = (act: (item: BudgetLineDto) => void) => () => {
    if (!line) return
    onOpenChange(false)
    act(line)
  }
  return (
    <Sheet open={line !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar
          title={
            line && (
              <span className="flex min-w-0 items-center gap-2.5">
                <CategoryIcon icon={line.icon} color={line.color} size="sm" />
                <span className="truncate">{line.name}</span>
              </span>
            )
          }
        />
        <SheetDescription className="sr-only">
          Ajouter une dépense, voir les opérations ou modifier le budget.
        </SheetDescription>
        <div className="px-2 pb-2">
          <OptionRow
            role="button"
            leading={
              <ActionIcon>
                <PlusIcon />
              </ActionIcon>
            }
            label="Ajouter une dépense"
            onClick={then(onAdd)}
          />
          <OptionRow
            role="button"
            leading={
              <ActionIcon>
                <ListIcon />
              </ActionIcon>
            }
            label="Voir les opérations"
            onClick={then((item) => {
              void navigate({
                to: ROUTES.transactions,
                search: { month, category: item.categoryId, kind: 'expense' },
              })
            })}
          />
          <OptionRow
            role="button"
            leading={
              <ActionIcon>
                <PencilIcon />
              </ActionIcon>
            }
            label="Modifier le budget"
            onClick={then(onEdit)}
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}
