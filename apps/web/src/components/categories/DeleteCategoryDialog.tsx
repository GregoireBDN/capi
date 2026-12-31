import { moveTargets } from '@capi/shared/categories'
import { categoryQuestion } from '@capi/shared/questions'
import { categoryIconComponent, ConfirmDialog, QuestionMove } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryPickerSheet } from './CategoryPicker'
import { categoryErrorMessage } from './errors'
import {
  afterCategoriesChanged,
  categoryUsageQuery,
  deleteCategory,
} from './queries'

interface DeleteCategoryDialogProps {
  /** Category to delete; null when closed. */
  category: CategoryDto | null
  /** Every category (targets are picked among them). */
  categories: readonly CategoryDto[]
  onClose: () => void
}

const lookOf = ({ name, icon, color }: CategoryDto) => ({
  name,
  icon: categoryIconComponent(icon),
  color,
})

/**
 * Deletes a category (#1875). When something uses it, a target category of
 * the same kind is required: everything moves there in one go, so no
 * transaction is left without a category.
 */
export function DeleteCategoryDialog({
  category,
  categories,
  onClose,
}: DeleteCategoryDialogProps) {
  // Kept while the window leaves.
  const [shown, setShown] = useState(category)
  if (category && category !== shown) setShown(category)
  if (!shown) return null
  return (
    <DeleteQuestion
      key={shown.id}
      open={category !== null}
      category={shown}
      categories={categories}
      onClose={onClose}
    />
  )
}

function DeleteQuestion({
  open,
  category,
  categories,
  onClose,
}: {
  open: boolean
  category: CategoryDto
  categories: readonly CategoryDto[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [targetId, setTargetId] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const usage = useQuery(categoryUsageQuery(category.id))
  const targets = moveTargets(categories, category)
  const target = targets.find(({ id }) => id === targetId)
  const { question, count, blocked } = categoryQuestion(
    category.name,
    usage.data,
    targets.length > 0,
  )

  useEffect(() => {
    if (!usage.isError || !open) return
    toast.error(categoryErrorMessage(usage.error))
    onClose()
  }, [usage.isError, usage.error, open, onClose])

  const remove = useMutation({
    mutationFn: () => deleteCategory(category.id, target?.id),
    onSuccess: async () => {
      toast.success(
        target
          ? `Catégorie supprimée · Rangée dans ${target.name}`
          : `Catégorie supprimée · ${category.name}`,
      )
      onClose()
      await afterCategoriesChanged(queryClient)
    },
    onError: (error) => toast.error(categoryErrorMessage(error)),
  })

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !next && onClose()}
        question={question}
        look={lookOf(category)}
        art={
          count !== null ? (
            <QuestionMove
              from={lookOf(category)}
              count={count}
              to={target ? lookOf(target) : null}
              label="Déplacer vers"
              onChoose={() => setChoosing(true)}
            />
          ) : undefined
        }
        disabled={!usage.isSuccess || blocked || (count !== null && !target)}
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      <CategoryPickerSheet
        open={open && choosing}
        onOpenChange={setChoosing}
        title="Déplacer vers"
        categories={targets}
        kinds={[category.kind]}
        value={targetId}
        onPick={setTargetId}
      />
    </>
  )
}
