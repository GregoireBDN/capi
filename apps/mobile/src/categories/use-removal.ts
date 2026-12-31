import { useEffect, useRef, useState } from 'react'
import { moveTargets } from '@capi/shared/categories'
import { categoryQuestion } from '@capi/shared/questions'
import type { CategoryDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { queryClient } from '#/lib/queries'
import { toastFailed } from '#/ui/Toast'
import { categoryFailure, usageQuery } from './queries'

const lookOf = ({ name, icon, color }: CategoryDto) => ({
  name,
  icon: categoryIcon(icon),
  color,
})

/**
 * « Supprimer » (#266, #1875): what uses the category is read first, then the
 * window asks, or asks where its content goes, so no operation is left
 * without a category.
 */
export function useRemoval({
  category,
  categories,
  onRemove,
  onChoose,
}: {
  category: CategoryDto | null
  categories: readonly CategoryDto[]
  /** With the category its content moves to, when something uses it. */
  onRemove: (category: CategoryDto, target: CategoryDto | undefined) => void
  /** Opens the page that chooses that category. */
  onChoose: () => void
}) {
  const [targetId, setTargetId] = useState<string | null>(null)
  const reading = useRef(false)
  // The panel may close while the usage is read: nothing is asked then.
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  const targets = category ? moveTargets(categories, category) : []

  async function question(target: CategoryDto | undefined) {
    if (!category || reading.current) return
    reading.current = true
    try {
      const usage = await queryClient.fetchQuery(usageQuery(category.id))
      if (!here.current) return
      const { count, blocked, ...asked } = categoryQuestion(
        category.name,
        usage,
        targets.length > 0,
      )
      ask({
        ...asked,
        look: lookOf(category),
        move:
          count === null
            ? undefined
            : {
                from: lookOf(category),
                count,
                to: target ? lookOf(target) : null,
                label: 'Déplacer vers',
                onChoose,
              },
        disabled: blocked,
        run: () => onRemove(category, count === null ? undefined : target),
      })
    } catch (error) {
      haptic.refused()
      toastFailed(categoryFailure(error))
    } finally {
      reading.current = false
    }
  }

  return {
    targets,
    targetId,
    start: () =>
      void question(targets.find((target) => target.id === targetId)),
    askWith: (target: CategoryDto) => {
      setTargetId(target.id)
      void question(target)
    },
  }
}
