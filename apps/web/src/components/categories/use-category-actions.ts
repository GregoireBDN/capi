import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '#/lib/toast'
import { categoryChanges } from '@capi/shared/categories'
import type { CategoryDraft as SharedDraft } from '@capi/shared/categories'
import type { CategoryDto, CategoryIcon } from '#/api/types.gen'
import { DEFAULT_CATEGORY_ICON } from './category-icons'
import { categoryErrorMessage } from './errors'
import {
  afterCategoriesChanged,
  createCategory,
  updateCategory,
} from './queries'

export type CategoryDraft = SharedDraft<CategoryIcon>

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
      const body = categoryChanges(category, draft)
      return Object.keys(body).length > 0
        ? updateCategory(category.id, body)
        : null
    },
    onSuccess: async (saved) => {
      onDone()
      if (!saved) return
      toast.success(
        category
          ? `Catégorie modifiée · ${saved.name}`
          : `Catégorie ajoutée · ${saved.name}`,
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
        toast.success(`Catégorie archivée · ${saved.name}`, {
          action: { label: 'Annuler', onClick: () => void undo() },
        })
      } else {
        toast.success(`Catégorie restaurée · ${saved.name}`)
      }
      await afterCategoriesChanged(queryClient)
    },
    onError,
  })

  return { save, archive }
}
