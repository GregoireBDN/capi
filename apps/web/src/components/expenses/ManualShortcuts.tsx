import { CategoryIcon, OptionGroup, OptionTile } from '@capi/ui'
import { SearchIcon } from 'lucide-react'
import type { ManualShortcut } from './manual-shortcuts'

/**
 * The shortcuts under the amount: one tap chooses the category (and a
 * habit's label), « Autre » opens every category and the search.
 */
export function ManualShortcuts({
  shortcuts,
  chosen,
  onPick,
  onMore,
}: {
  shortcuts: readonly ManualShortcut[]
  /** What was tapped, once a category was chosen. */
  chosen: { categoryId: string; label: string } | null
  onPick: (shortcut: ManualShortcut) => void
  onMore: () => void
}) {
  if (shortcuts.length === 0) return null
  const isChosen = ({ habit, category }: ManualShortcut) =>
    chosen !== null &&
    category.id === chosen.categoryId &&
    (habit
      ? habit.label === chosen.label
      : !shortcuts.some((other) => other.habit?.label === chosen.label))
  return (
    <div role="radiogroup" aria-label="Catégorie" className="shrink-0 pb-2">
      <OptionGroup title="Raccourcis" layout="tiles" titleHidden>
        {shortcuts.map((shortcut) => {
          const { habit, category } = shortcut
          return (
            <OptionTile
              key={habit ? `habit-${habit.label}` : category.id}
              selected={isChosen(shortcut)}
              leading={
                <CategoryIcon icon={category.icon} color={category.color} />
              }
              label={habit ? habit.label : category.name}
              detail={habit ? category.name : undefined}
              onClick={() => onPick(shortcut)}
            />
          )
        })}
        <OptionTile
          role="button"
          leading={<CategoryIcon icon={null} fallback={SearchIcon} />}
          label="Autre"
          aria-label="Autre catégorie"
          onClick={onMore}
        />
      </OptionGroup>
    </div>
  )
}
