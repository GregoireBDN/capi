import type { CategoryDto } from '#/api/types.gen'
import { DetailPage } from '#/operations/DetailPage'
import { CategoryPicker } from '#/ui/CategoryPicker'

/**
 * « Déplacer vers », a page of the category's panel: where its content goes
 * before it is deleted. A tap chooses and brings the question back.
 */
export function MovePage({
  category,
  targets,
  value,
  onBack,
  onPick,
}: {
  category: CategoryDto
  targets: readonly CategoryDto[]
  value: string | null
  onBack: () => void
  onPick: (target: CategoryDto) => void
}) {
  return (
    <DetailPage
      title="Déplacer vers"
      back="Retour à la catégorie"
      onBack={onBack}
    >
      <CategoryPicker
        categories={targets}
        kinds={[category.kind]}
        value={value}
        onPick={({ id }) => {
          const target = targets.find((own) => own.id === id)
          if (target) onPick(target)
        }}
      />
    </DetailPage>
  )
}
