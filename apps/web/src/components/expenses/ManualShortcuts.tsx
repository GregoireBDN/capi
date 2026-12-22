import type { CSSProperties } from 'react'
import { CategoryIcon, cn, OptionGroup, OptionTile, SheetDock } from '@capi/ui'
import { LayoutGridIcon } from 'lucide-react'
import type { ManualShortcut } from './manual-shortcuts'

/**
 * The shortcuts under the amount: one tap chooses the category (and a
 * habit's label). Every other category is behind « Toutes les catégories »,
 * in the dock right above the keyboard (the owner's choice: no « Autre »
 * disc that looks like a category, no search field there).
 */
export function ManualShortcuts({
  shortcuts,
  chosen,
  missing,
  onPick,
  onMore,
}: {
  shortcuts: readonly ManualShortcut[]
  /** What was tapped, once a category was chosen. */
  chosen: { categoryId: string; label: string } | null
  /** « Suivant » without one: said in red, the discs ringed red. */
  missing: boolean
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
      {/* Until one is tapped, said in blue, each disc faintly ringed, and ›
          waits (ManualEditorBar): the owner found the choice unclear. */}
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
      <OptionGroup
        title="Raccourcis"
        layout="tiles"
        titleHidden
        className={cn(
          chosen === null &&
            '[&_[data-slot=category-icon]]:ring-primary/25 [&_[data-slot=category-icon]]:ring-2',
          chosen === null &&
            missing &&
            '[&_[data-slot=category-icon]]:ring-destructive/60',
        )}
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
      {/* Its frame where there is no dock (a modal on a computer). */}
      <div className="px-4 pt-2">
        <SheetDock>
          <button
            type="button"
            onClick={onMore}
            style={{ '--fill': 'var(--primary)' } as CSSProperties}
            className="flat-fill text-primary focus-visible:ring-ring/50 flex h-[44px] w-full items-center justify-center gap-2 rounded-full font-semibold outline-none focus-visible:ring-[3px]"
          >
            <LayoutGridIcon aria-hidden className="size-[20px]" />
            <span className="cap-trim">Toutes les catégories</span>
          </button>
        </SheetDock>
      </div>
    </div>
  )
}
