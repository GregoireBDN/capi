import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  CategoryDto,
  CategoryIcon,
  TransactionKind,
  UpdateCategoryDto,
} from '#/api/types.gen'
import { DEFAULT_CATEGORY_ICON } from './category-icons'
import { categoryErrorMessage } from './errors'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import {
  afterCategoriesChanged,
  createCategory,
  updateCategory,
} from './queries'

export interface CategoryDraft {
  name: string
  kind: TransactionKind
  color: string
  icon: CategoryIcon | null
}

/** What changed only: an unused `kind` or `color` is never sent. */
function changes(category: CategoryDto, draft: CategoryDraft) {
  const body: UpdateCategoryDto = {}
  if (draft.name !== category.name) body.name = draft.name
  if (draft.kind !== category.kind) body.kind = draft.kind
  if (draft.color !== (category.color ?? DEFAULT_CATEGORY_COLOR))
    body.color = draft.color
  if (draft.icon !== category.icon) body.icon = draft.icon
  return body
}

/** Saves a category (new when null), archives it or brings it back. */
export function useCategoryActions(
  category: CategoryDto | null,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  const onError = (error: unknown) => toast.error(categoryErrorMessage(error))

  const save = useMutation({
    mutationFn: async (typed: CategoryDraft) => {
      const draft = { ...typed, name: typed.name.trim() }
      if (!category) {
        return createCategory({
          ...draft,
          icon: draft.icon ?? DEFAULT_CATEGORY_ICON,
        })
      }
      const body = changes(category, draft)
      return Object.keys(body).length > 0
        ? updateCategory(category.id, body)
        : null
    },
    onSuccess: async (saved) => {
      onDone()
      if (!saved) return
      toast.success(
        category
          ? `Catégorie ${saved.name} modifiée`
          : `Catégorie ${saved.name} ajoutée`,
      )
      await afterCategoriesChanged(queryClient)
    },
    onError,
  })

  const archive = useMutation({
    mutationFn: (archived: boolean) =>
      updateCategory(category!.id, { archived }),
    onSuccess: async (saved, archived) => {
      onDone()
      if (archived) {
        // The panel is gone by then: a plain call, not this mutation.
        const undo = () =>
          updateCategory(saved.id, { archived: false })
            .then(() => afterCategoriesChanged(queryClient))
            .catch(onError)
        toast.success(`Catégorie ${saved.name} archivée`, {
          action: { label: 'Annuler', onClick: () => void undo() },
        })
      } else {
        toast.success(`Catégorie ${saved.name} restaurée`)
      }
      await afterCategoriesChanged(queryClient)
    },
    onError,
  })

  return { save, archive }
}
