import { CategoryIcon, OptionGroup, OptionRow, OptionTile } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { searchable } from '@capi/shared/category-sections'
import type { CategorySection } from '@capi/shared/category-sections'
import { kindLabelOf } from '@capi/shared/refunds'

/** A usual label and the category it is usually filed in. */
export interface CategoryHabit {
  label: string
  categoryId?: string | null
}

/** Habits shown at most, so the categories stay in view. */
const HABITS_MAX = 6

/**
 * The usual labels a search finds, by their own name (their category is a
 * result already). Without a search they are under the amount (#1231).
 */
export function foundHabits(
  habits: readonly CategoryHabit[],
  query: string,
): CategoryHabit[] {
  const wanted = searchable(query)
  if (wanted === '') return []
  return habits
    .filter((habit) => searchable(habit.label).includes(wanted))
    .slice(0, HABITS_MAX)
}

/** A category as a tile, the same everywhere one is chosen (#1834). */
export function CategoryTile({
  category,
  selected,
  onPick,
}: {
  category: CategoryDto
  selected: boolean
  onPick: () => void
}) {
  return (
    <OptionTile
      selected={selected}
      leading={<CategoryIcon icon={category.icon} color={category.color} />}
      label={category.name}
      onClick={onPick}
    />
  )
}

/** « Nouvelle catégorie « … » » under a search that names none (#394). */
function CreateRow({
  kindLabel,
  name,
  creating,
  onCreate,
}: {
  kindLabel: string
  name: string
  creating: boolean
  onCreate: () => void
}) {
  return (
    <OptionRow
      role="button"
      disabled={creating}
      leading={
        <span
          aria-hidden
          className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-lg [&_svg]:size-[0.85rem]"
        >
          <PlusIcon />
        </span>
      }
      label={`Nouvelle catégorie « ${name} »`}
      detail={kindLabel}
      onClick={onCreate}
    />
  )
}

interface CategoryPickerListProps {
  /** The categories by kind, or those a search finds. */
  sections: readonly CategorySection<CategoryDto>[]
  /** Several kinds are offered: each section says its own. */
  titled: boolean
  query: string
  value: string | null
  habits: readonly CategoryHabit[]
  byId: ReadonlyMap<string, CategoryDto>
  habitChosen: string | undefined
  onPick: (category: CategoryDto) => void
  onPickHabit: ((habit: CategoryHabit) => void) | undefined
  none: { label: string; selected: boolean; onPick: () => void } | undefined
  /** « Nouvelle catégorie « … » », when the search names none. */
  create: {
    name: string
    kinds: readonly TransactionKind[]
    creating: boolean
    onCreate: (kind: TransactionKind) => void
  } | null
}

/** The usual labels found, each with its category's icon. */
function HabitGroup({
  habits,
  byId,
  isChosen,
  onPick,
}: {
  habits: readonly CategoryHabit[]
  byId: ReadonlyMap<string, CategoryDto>
  isChosen: (habit: CategoryHabit) => boolean
  onPick: ((habit: CategoryHabit) => void) | undefined
}) {
  if (habits.length === 0) return null
  return (
    <OptionGroup title="Habituels" layout="tiles">
      {habits.map((habit) => {
        const usual = habit.categoryId ? byId.get(habit.categoryId) : undefined
        return (
          <OptionTile
            key={`habit-${habit.label}`}
            selected={isChosen(habit)}
            leading={
              <CategoryIcon
                icon={usual?.icon ?? null}
                color={usual?.color ?? null}
              />
            }
            label={habit.label}
            detail={usual?.name}
            onClick={() => onPick?.(habit)}
          />
        )
      })}
    </OptionGroup>
  )
}

/**
 * The picker's list (#1834, the owner's « Rien à choisir »): every category
 * as a white tile, a section for each kind. Money in files under « Revenus »
 * or « Remboursement de… »: the category tapped says which.
 */
export function CategoryPickerList(props: CategoryPickerListProps) {
  const { sections, titled, query, value, habits, habitChosen, none } = props
  const { create } = props
  const searching = searchable(query) !== ''
  const isHabitChosen = (habit: CategoryHabit) =>
    habitChosen !== undefined &&
    searchable(habit.label) === searchable(habitChosen)
  const habitSelected = habits.some(isHabitChosen)
  const nothingFound =
    searching && sections.length === 0 && habits.length === 0 && !create
  const noneTile = !searching && none && (
    <OptionTile
      selected={none.selected}
      leading={<CategoryIcon icon={null} color={null} />}
      label={none.label}
      onClick={none.onPick}
    />
  )
  return (
    <>
      <div role="radiogroup" aria-label="Catégorie">
        <HabitGroup
          habits={habits}
          byId={props.byId}
          isChosen={isHabitChosen}
          onPick={props.onPickHabit}
        />
        {sections.map(({ kind, title, categories }) => (
          <OptionGroup
            key={kind}
            title={title}
            layout="tiles"
            titleHidden={!titled}
            className={titled ? undefined : 'pt-3'}
          >
            {categories.map((category) => (
              <CategoryTile
                key={category.id}
                category={category}
                selected={!habitSelected && category.id === value}
                onPick={() => props.onPick(category)}
              />
            ))}
            {!titled && noneTile}
          </OptionGroup>
        ))}
        {titled && noneTile && (
          <OptionGroup title="Plus tard" layout="tiles">
            {noneTile}
          </OptionGroup>
        )}
        {nothingFound && (
          <p className="text-muted-foreground px-5 py-3 text-[15px]">
            Aucune catégorie « {query.trim()} ».
          </p>
        )}
      </div>
      {create?.kinds.map((kind) => (
        <CreateRow
          key={kind}
          name={create.name}
          creating={create.creating}
          kindLabel={kindLabelOf(kind, false)}
          onCreate={() => create.onCreate(kind)}
        />
      ))}
    </>
  )
}
