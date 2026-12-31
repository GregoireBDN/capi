import { pickableCategories } from '@capi/shared/categories'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { useState } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { KindTiles } from '#/ui/KindTiles'

/** A category among a kind's own, the kind chosen over them. */
export function CategoryChoice({
  categories,
  kind: first,
  moneyIn,
  value,
  onPick,
}: {
  categories: readonly CategoryDto[]
  kind: TransactionKind
  /** « Remboursement » in place of « Dépense » (#1834). */
  moneyIn: boolean
  value: string | null
  onPick: (category: CategoryDto) => void
}) {
  const theme = useTheme()
  const [kind, setKind] = useState(first)
  const offered = pickableCategories(categories, value ?? '').filter(
    (category) => category.kind === kind,
  )
  return (
    <>
      <KindTiles moneyIn={moneyIn} value={kind} onChange={setKind} />
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value}
          onChange={(id) => onPick(offered.find((one) => one.id === id)!)}
          options={offered.map(({ id, name, icon, color }) => ({
            value: id,
            label: name,
            icon: categoryIcon(icon),
            color: color ?? theme.muted,
          }))}
        />
      </Card>
    </>
  )
}
