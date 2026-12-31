import {
  CategoryIcon,
  cn,
  deep,
  OptionGroup,
  OptionTile,
  SheetDock,
} from '@capi/ui'
import { LayoutGridIcon, SearchIcon } from 'lucide-react'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryTile } from '#/components/categories'
import type { CategorySection } from '@capi/shared/category-sections'
import type { ManualShortcut } from './manual-shortcuts'

/**
 * The dock's key: every category, or a search among those shown. Full deep
 * blue (the owner's « Bleu nuit », #1834): neither a white category nor the
 * blue of the chosen one.
 */
function MoreKey({ all, onMore }: { all: boolean; onMore: () => void }) {
  const Icon = all ? SearchIcon : LayoutGridIcon
  return (
    <button
      type="button"
      onClick={onMore}
      style={{ backgroundColor: deep('var(--primary)') }}
      className="key-shadow focus-visible:ring-ring/50 flex h-[56px] w-full items-center justify-center gap-2 rounded-full font-semibold text-white transition-[filter] outline-none hover:brightness-110 focus-visible:ring-[3px] active:brightness-90"
    >
      <Icon aria-hidden className="size-[20px]" />
      <span className="cap-trim">
        {all ? 'Rechercher une catégorie' : 'Toutes les catégories'}
      </span>
    </button>
  )
}

/**
 * The categories under the amount: one tap chooses the category (and a
 * habit's label). An expense has shortcuts, every other category behind
 * « Toutes les catégories », in the dock right above the keyboard (the
 * owner's choice: no « Autre » that looks like a category, no search field
 * there). Money in has them all, under « Revenus » and « Remboursement
 * de… » (#1834): the one tapped says which it is.
 */
export function ManualShortcuts({
  shortcuts,
  sections,
  chosen,
  missing,
  onPick,
  onMore,
}: {
  shortcuts: readonly ManualShortcut[]
  /** Money in: every category, by kind. */
  sections: readonly CategorySection<CategoryDto>[]
  /** What was tapped, once a category was chosen. */
  chosen: { categoryId: string; label: string } | null
  /** « Suivant » without one: said in red, the tiles ringed red. */
  missing: boolean
  onPick: (shortcut: ManualShortcut) => void
  onMore: () => void
}) {
  const isChosen = ({ habit, category }: ManualShortcut) =>
    chosen !== null &&
    category.id === chosen.categoryId &&
    (habit
      ? habit.label === chosen.label
      : !shortcuts.some((other) => other.habit?.label === chosen.label))
  return (
    <div
      role="radiogroup"
      aria-label="Catégorie"
      className={cn(
        'shrink-0 pb-2 text-left',
        missing &&
          '[&_[data-slot=option-tile]]:ring-destructive/60 [&_[data-slot=option-tile]]:ring-2',
      )}
    >
      {/* Until one is tapped, said in blue, and › waits (ManualEditorBar):
          the owner found the choice unclear. */}
      {chosen === null && (
        <p
          aria-hidden={!missing}
          role={missing ? 'alert' : undefined}
          className={cn(
            'cap-trim pb-2 text-center text-[15px] font-semibold',
            missing ? 'text-destructive' : 'text-primary',
          )}
        >
          Choisis une catégorie
        </p>
      )}
      {shortcuts.length > 0 && (
        <OptionGroup
          title={sections.length > 0 ? 'Habituels' : 'Raccourcis'}
          layout="tiles"
          titleHidden={sections.length === 0}
        >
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
        </OptionGroup>
      )}
      {sections.map(({ kind, title, categories }) => (
        <OptionGroup key={kind} title={title} layout="tiles">
          {categories.map((category) => (
            <CategoryTile
              key={category.id}
              category={category}
              selected={isChosen({ habit: null, category })}
              onPick={() => onPick({ habit: null, category })}
            />
          ))}
        </OptionGroup>
      ))}
      <div className="px-4 pt-2">
        <SheetDock>
          <MoreKey all={sections.length > 0} onMore={onMore} />
        </SheetDock>
      </div>
    </div>
  )
}
