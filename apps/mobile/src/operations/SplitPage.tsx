import { CircleHelp, Plus, Split, Trash2, X } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { centsToInput } from '@capi/shared/amounts'
import { pickableCategories } from '@capi/shared/categories'
import { formatCents } from '@capi/shared/money'
import {
  draftSplitError,
  isRefundPart,
  remainingCents,
  typedSplitParts,
} from '@capi/shared/transaction-split'
import type { SplitPartDraft } from '@capi/shared/transaction-split'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { DetailPage } from './DetailPage'

import { AmountBox, NARROW } from './AmountBox'

/** The parts a split opens on: the whole in its category, and an empty one. */
function startingParts(item: TransactionDto): SplitPartDraft[] {
  return [
    {
      categoryId: item.categoryId ?? '',
      amount: centsToInput(Math.abs(item.amountCents)),
    },
    { categoryId: '', amount: '' },
  ]
}

/**
 * Splitting between categories (#357): a category and an amount per part,
 * what is left to allocate under them. A part's category is the panel's
 * next page.
 */
export function SplitPage({
  item,
  parts,
  categories,
  onChange,
  onBack,
  onCategory,
}: {
  item: TransactionDto
  parts: readonly SplitPartDraft[]
  categories: readonly CategoryDto[]
  onChange: (parts: SplitPartDraft[]) => void
  onBack: () => void
  /** Opens the categories for the part at `index`. */
  onCategory: (index: number) => void
}) {
  const theme = useTheme()
  const tight = useWindowDimensions().width <= NARROW
  const byId = new Map(categories.map((category) => [category.id, category]))
  const sign = Math.sign(item.amountCents)
  const left = remainingCents(
    item.amountCents,
    typedSplitParts(parts, item.amountCents),
  )
  const error = draftSplitError(parts, item.amountCents, categories)
  const change = (index: number, amount: string) =>
    onChange(
      parts.map((part, at) => (at === index ? { ...part, amount } : part)),
    )

  if (parts.length === 0)
    return (
      <DetailPage title="Répartir" onBack={onBack}>
        <T size={16.5} color={theme.muted}>
          Une opération peut compter dans plusieurs catégories : chaque part a
          la sienne et son montant.
        </T>
        <Button
          label="Répartir entre catégories"
          icon={Split}
          onPress={() => {
            haptic.choice()
            onChange(startingParts(item))
          }}
        />
      </DetailPage>
    )

  return (
    <DetailPage title="Répartir" onBack={onBack}>
      <Card style={{ paddingVertical: 6, paddingLeft: 7, paddingRight: 10 }}>
        {parts.map((part, index) => {
          const category = byId.get(part.categoryId)
          const refund = category && isRefundPart(item, category.kind)
          return (
            // The parts have no id of their own: their place is theirs.
            <View
              key={index}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Press
                sink={0.98}
                accessibilityLabel={`Catégorie de la part ${index + 1}, ${
                  category?.name ?? 'à choisir'
                }`}
                onPress={() => {
                  haptic.open()
                  onCategory(index)
                }}
                style={{
                  flex: 1,
                  minHeight: 56,
                  gap: 12,
                  paddingHorizontal: 7,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                {!tight && (
                  <Disc
                    size={36}
                    icon={category ? categoryIcon(category.icon) : CircleHelp}
                    color={category?.color ?? null}
                  />
                )}
                <View style={{ flex: 1 }}>
                  <T
                    size={18}
                    numberOfLines={1}
                    color={category ? theme.foreground : theme.muted}
                  >
                    {category?.name ?? 'Catégorie'}
                  </T>
                  {refund && (
                    <T size={15} color={theme.muted} numberOfLines={1}>
                      Remboursement
                    </T>
                  )}
                </View>
              </Press>
              <AmountBox
                tight={tight}
                label={`Montant de la part ${index + 1}`}
                value={part.amount}
                onChange={(amount) => change(index, amount)}
              />
              <RoundKey
                label={`Retirer la part ${index + 1}`}
                icon={X}
                onPress={() => {
                  haptic.key()
                  // One part left is no split any more.
                  onChange(
                    parts.length <= 2
                      ? []
                      : parts.filter((_, at) => at !== index),
                  )
                }}
              />
            </View>
          )
        })}
      </Card>
      <View
        accessible
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: 10,
        }}
      >
        <T size={17} color={theme.muted}>
          {left === 0 ? 'Tout est réparti' : 'Reste à répartir'}
        </T>
        {left !== 0 && (
          <T size={17} weight={600} tabular color={theme.warning}>
            {formatCents(left)}
          </T>
        )}
      </View>
      {error && left === 0 && (
        <T size={16} color={theme.destructive} accessibilityRole="alert">
          {error}
        </T>
      )}
      <Button
        kind="quiet"
        label="Ajouter une part"
        icon={Plus}
        onPress={() => {
          haptic.key()
          onChange([
            ...parts,
            {
              categoryId: '',
              // Offers what is left.
              amount: left * sign > 0 ? centsToInput(Math.abs(left)) : '',
            },
          ])
        }}
      />
      <Button
        kind="danger"
        label="Retirer la répartition"
        icon={Trash2}
        onPress={() => {
          haptic.key()
          onChange([])
        }}
      />
    </DetailPage>
  )
}

/** The category of one part of a split, the panel's third page. */
export function PartCategoryPage({
  value,
  categories,
  onBack,
  onPick,
}: {
  value: string
  categories: readonly CategoryDto[]
  onBack: () => void
  onPick: (categoryId: string) => void
}) {
  const theme = useTheme()
  return (
    <DetailPage
      title="Catégorie de la part"
      back="Retour à la répartition"
      onBack={onBack}
    >
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value || null}
          onChange={onPick}
          options={pickableCategories(categories, value).map(
            ({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            }),
          )}
        />
      </Card>
    </DetailPage>
  )
}
