import { View } from 'react-native'
import { categorySections, entryKinds } from '@capi/shared/category-sections'
import type { CategoryDto } from '#/api/types.gen'
import {
  CategoryPicker,
  CategoryTile,
  GROUP_GAP,
  NoCategoryTile,
  TileGroup,
} from '#/ui/CategoryPicker'
import { isMoneyIn } from './draft'
import type { Draft, Shortcut } from './draft'

/**
 * The categories under the amount. An expense and a transfer have their
 * shortcuts, every other one behind « Toutes les catégories ». Money in has
 * them all, under « Revenus » and « Remboursement de… » (#1834): the one
 * tapped says which it is, nothing to choose first.
 */
export function AmountCategories({
  draft,
  shortcuts,
  categories,
  showAll,
  missing,
  onPick,
}: {
  draft: Draft
  shortcuts: readonly Shortcut[]
  categories: readonly CategoryDto[]
  /** Every category, with the search. */
  showAll: boolean
  /** « › » was pressed without one. */
  missing: boolean
  /** A category, or null for « Sans catégorie ». */
  onPick: (shortcut: Shortcut | null) => void
}) {
  const transfer = draft.kind === 'transfer'
  const moneyIn = isMoneyIn(draft)
  const kinds = entryKinds(draft.kind, moneyIn)
  const without = {
    chosen: draft.picked && draft.categoryId === null,
    onPick: () => onPick(null),
  }
  if (showAll)
    return (
      <CategoryPicker
        categories={categories}
        kinds={kinds}
        moneyIn={moneyIn}
        value={draft.categoryId}
        none={draft.kind === 'expense' ? undefined : without}
        missing={missing}
        searching={moneyIn}
        onPick={(category) => onPick({ label: null, category })}
      />
    )
  const usual = shortcuts.some(({ label }) => label === draft.label)
  const isChosen = ({ label, category }: Shortcut) =>
    category.id === draft.categoryId &&
    (label === null ? !usual : label === draft.label)
  const tile = (shortcut: Shortcut) => (
    <CategoryTile
      key={`${shortcut.category.id}-${shortcut.label}`}
      category={shortcut.category}
      label={shortcut.label}
      chosen={isChosen(shortcut)}
      missing={missing}
      onPress={() => onPick(shortcut)}
    />
  )
  const sections = moneyIn
    ? categorySections(categories, { kinds, moneyIn })
    : []
  return (
    <View style={{ gap: GROUP_GAP }}>
      {(shortcuts.length > 0 || transfer) && (
        <TileGroup title={moneyIn ? 'Habituels' : undefined}>
          {shortcuts.map(tile)}
          {transfer && (
            <NoCategoryTile chosen={without.chosen} onPress={without.onPick} />
          )}
        </TileGroup>
      )}
      {sections.map((section) => (
        <TileGroup key={section.kind} title={section.title}>
          {section.categories.map((category) =>
            tile({ label: null, category }),
          )}
        </TileGroup>
      ))}
    </View>
  )
}
