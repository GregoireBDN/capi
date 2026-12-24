import { OptionGroup, OptionRow } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SplitIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import {
  categoryErrorMessage,
  CategoryPicker,
  createCategory,
  DEFAULT_CATEGORY_ICON,
} from '#/components/categories'
import type { CategoryHabit } from '#/components/categories'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { onOfflinePage } from '#/lib/network-error'
import { categoriesQuery } from '#/lib/queries'
import { KIND_ICONS } from './manual-steps'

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

/** An edit's other kinds: « Classer en revenu »… */
function OtherKinds({
  kinds,
  onChange,
}: {
  kinds: readonly { kind: TransactionKind; label: string }[]
  onChange: (kind: TransactionKind) => void
}) {
  return (
    <OptionGroup title="Un autre type">
      {kinds.map(({ kind: other, label }) => {
        const Icon = KIND_ICONS[other]
        return (
          <OptionRow
            key={other}
            role="button"
            leading={
              <span className="bg-muted text-muted-foreground flex size-[36px] shrink-0 items-center justify-center rounded-full">
                <Icon aria-hidden className="size-[18px]" />
              </span>
            }
            label={`Classer en ${label.toLowerCase()}`}
            detail="Ses catégories, ou sans catégorie"
            onClick={() => onChange(other)}
          />
        )
      })}
    </OptionGroup>
  )
}

interface ManualCategoryStepProps {
  categories: readonly CategoryDto[]
  categoryId: string
  onPick: (categoryId: string) => void
  kind: TransactionKind
  editing: boolean
  /** An edit's other kinds, with their names. */
  otherKinds: readonly { kind: TransactionKind; label: string }[]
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
      // The kind is chosen before adding (#398): its categories only.
      kinds={[kind]}
      kind={kind}
      footer={
        editing && (
          <OtherKinds kinds={props.otherKinds} onChange={props.onKindChange} />
        )
      }
      habits={editing ? [] : props.habits}
      habitChosen={props.habitChosen}
      onPickHabit={props.onPickHabit}
      preferred={props.preferred}
      tiles={props.tiles}
      onCreate={
        editing || onOfflinePage()
          ? undefined
          : (name) => created.mutate({ name, kind })
      }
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
