import type { CategoryDto } from '#/api/types.gen'
import { DetailPage } from '#/operations/DetailPage'
import { CategoryPicker } from '#/ui/CategoryPicker'

/** « Classer dans », a page of the rule's panel; a tap chooses and goes back. */
export function CategoryPage({
  categories,
  value,
  onBack,
  onPick,
}: {
  categories: readonly CategoryDto[]
  /** '' before a first choice. */
  value: string
  onBack: () => void
  onPick: (categoryId: string) => void
}) {
  return (
    <DetailPage title="Classer dans" back="Retour à la règle" onBack={onBack}>
      <CategoryPicker
        categories={categories}
        value={value || null}
        onPick={({ id }) => {
          onPick(id)
          onBack()
        }}
      />
    </DetailPage>
  )
}
