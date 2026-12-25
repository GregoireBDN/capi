import { useState } from 'react'
import { pickableCategories } from '@capi/shared/categories'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import type { CategoryDto } from '#/api/types.gen'
import { KIND_ICONS, KIND_WORDS } from '#/categories/kinds'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'

/**
 * « Classer dans », a page of the rule's panel: the kind, then its
 * categories; a tap chooses and goes back.
 */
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
  const theme = useTheme()
  const chosen = categories.find((category) => category.id === value)
  const [kind, setKind] = useState<TransactionKind>(chosen?.kind ?? 'expense')
  return (
    <DetailPage title="Classer dans" back="Retour à la règle" onBack={onBack}>
      <ChoiceTiles
        options={TRANSACTION_KINDS.map((own) => ({
          value: own,
          label: KIND_WORDS[own],
          icon: KIND_ICONS[own],
        }))}
        value={kind}
        onChange={setKind}
      />
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value || null}
          onChange={(categoryId) => {
            onPick(categoryId)
            onBack()
          }}
          options={pickableCategories(categories, value)
            .filter((category) => category.kind === kind)
            .map(({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            }))}
        />
      </Card>
    </DetailPage>
  )
}
