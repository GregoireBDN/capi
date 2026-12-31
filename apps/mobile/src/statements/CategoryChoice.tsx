import { pickableCategories } from '@capi/shared/categories'
import { KIND_LABELS, TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { useState } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'

/** A category among a kind's own, the kind chosen over them. */
export function CategoryChoice({
  categories,
  kind: first,
  only = false,
  value,
  onPick,
}: {
  categories: readonly CategoryDto[]
  kind: TransactionKind
  /** No other kind to choose. */
  only?: boolean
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
      {!only && (
        <ChoiceTiles
          options={TRANSACTION_KINDS.map((one) => ({
            value: one,
            label: KIND_LABELS[one],
          }))}
          value={kind}
          onChange={setKind}
        />
      )}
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
