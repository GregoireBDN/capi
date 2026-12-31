import { OptionRow } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SplitIcon } from 'lucide-react'
import { toast } from '#/lib/toast'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import {
  categoryErrorMessage,
  CategoryPicker,
  createCategory,
  DEFAULT_CATEGORY_ICON,
} from '#/components/categories'
import type { CategoryHabit } from '#/components/categories'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { categoriesQuery } from '#/lib/queries'

/** A split's categories are its parts' (#74): changed on its screen. */
function SplitCategories({
  names,
  onOpen,
}: {
  names: string
  onOpen: () => void
}) {
  return (
    <div
      data-sheet-scroll=""
      className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pt-4 pb-6"
    >
      <p className="text-sm">
        Répartie entre {names}. Ses catégories se changent dans la répartition.
      </p>
      <div className="card-surface overflow-hidden rounded-card">
        <OptionRow
          role="button"
          leading={<SplitIcon aria-hidden className="size-[18px]" />}
          label="Modifier la répartition"
          onClick={onOpen}
        />
      </div>
    </div>
  )
}

interface ManualCategoryStepProps {
  categories: readonly CategoryDto[]
  categoryId: string
  onPick: (categoryId: string) => void
  kind: TransactionKind
  /** Money in: « Revenu » or « Remboursement » (#1834). */
  moneyIn: boolean
  editing: boolean
  onKindChange: (kind: TransactionKind) => void
  /** A split: its categories' names, and its screen. */
  split: { names: string; onOpen: () => void } | null
  habits: readonly CategoryHabit[]
  habitChosen: string
  onPickHabit: (habit: CategoryHabit) => void
  preferred: readonly string[]
  /** It may stay without a category. */
  allowNone: boolean
  /** Discs instead of rows (adding, #1231). */
  tiles: boolean
}

/** « Nouvelle catégorie », from a name searched for while adding. */
function useNewCategory(onPick: (categoryId: string) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; kind: TransactionKind }) =>
      createCategory({
        ...body,
        color: DEFAULT_CATEGORY_COLOR,
        icon: DEFAULT_CATEGORY_ICON,
      }),
    onSuccess: async (created) => {
      const { queryKey } = categoriesQuery
      await queryClient.invalidateQueries({ queryKey })
      onPick(created.id)
    },
    onError: (error) => toast.error(categoryErrorMessage(error)),
  })
}

/**
 * The kinds offered over the categories: an edit's, all three. Adding, the
 * kind was chosen before (#398), but money in is an income or a refund,
 * told here with its category (#1834).
 */
function kindsOffered({
  editing,
  kind,
  moneyIn,
}: Pick<ManualCategoryStepProps, 'editing' | 'kind' | 'moneyIn'>) {
  if (editing) return undefined
  return moneyIn && kind !== 'transfer' ? MONEY_IN_KINDS : [kind]
}
const MONEY_IN_KINDS: readonly TransactionKind[] = ['income', 'expense']

/** « Catégorie »: the kind's categories, the usual labels first. */
export function ManualCategoryStep(props: ManualCategoryStepProps) {
  const { split, editing, kind, categoryId } = props
  const created = useNewCategory(props.onPick)
  if (split) return <SplitCategories {...split} />
  return (
    <CategoryPicker
      categories={props.categories}
      value={categoryId || null}
      onPick={props.onPick}
      kinds={kindsOffered(props)}
      moneyIn={props.moneyIn}
      kind={kind}
      onKindChange={props.onKindChange}
      habits={editing ? [] : props.habits}
      habitChosen={props.habitChosen}
      onPickHabit={props.onPickHabit}
      preferred={props.preferred}
      tiles={props.tiles}
      onCreate={editing ? undefined : (name) => created.mutate({ name, kind })}
      creating={created.isPending}
      none={
        props.allowNone
          ? {
              label: editing ? 'Sans catégorie, à revoir' : 'Sans catégorie',
              detail: editing ? undefined : 'À classer plus tard',
              selected: categoryId === '',
              onPick: () => props.onPick(''),
            }
          : undefined
      }
    />
  )
}
