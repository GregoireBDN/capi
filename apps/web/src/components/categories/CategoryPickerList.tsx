import { CategoryIcon, OptionGroup, OptionRow, OptionTile } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { kindLabelOf } from '@capi/shared/refunds'

/** A usual label and the category it is usually filed in. */
export interface CategoryHabit {
  label: string
  categoryId?: string | null
}

/** Habits shown at most, so the categories stay in view. */
const HABITS_MAX = 5
/** « Les plus utilisées » at most. */
const MOST_USED_MAX = 4

/** Lowercase, without accents, for the search. */
export function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/**
 * The habits and « Les plus utilisées » the picker shows. Discs (#1231):
 * the habits are under the amount, here searched only, by their own name
 * (their category is a result); no « Les plus utilisées ».
 */
export function pickerShortlists({
  habits,
  preferred,
  mostUsedIds,
  byId,
  kind,
  wanted,
  tiles,
}: {
  habits: readonly CategoryHabit[]
  preferred: readonly string[]
  mostUsedIds: readonly string[]
  byId: ReadonlyMap<string, CategoryDto>
  kind: TransactionKind
  /** The search, as `searchable` makes it; empty when none. */
  wanted: string
  tiles: boolean
}) {
  const searching = wanted !== ''
  const matches = (text: string) => searchable(text).includes(wanted)
  const shownHabits = (tiles && !searching ? [] : habits)
    .filter((habit) => {
      const usual = habit.categoryId ? byId.get(habit.categoryId) : undefined
      if (usual && usual.kind !== kind) return false
      return (
        !searching ||
        matches(habit.label) ||
        (!tiles && usual !== undefined && matches(usual.name))
      )
    })
    .slice(0, HABITS_MAX)
  const mostUsed =
    searching || tiles
      ? []
      : [...new Set([...preferred, ...mostUsedIds])]
          .map((id) => byId.get(id))
          .filter(
            (category): category is CategoryDto => category?.kind === kind,
          )
          .slice(0, MOST_USED_MAX)
  return { shownHabits, mostUsed }
}

/** Nothing to pick or create for the search (discs: no habit either). */
function nothingIn({
  results,
  tiles,
  shownHabits,
  create,
}: Pick<
  CategoryPickerListProps,
  'results' | 'tiles' | 'shownHabits' | 'create'
>) {
  if (results.length > 0 || create !== null) return false
  return !tiles || shownHabits.length === 0
}

/** A usual label, drawn with its usual category's icon. */
function HabitChoice({
  Choice,
  habit,
  usual,
  selected,
  onPick,
}: {
  Choice: typeof OptionRow | typeof OptionTile
  habit: CategoryHabit
  usual: CategoryDto | undefined
  selected: boolean
  onPick: () => void
}) {
  return (
    <Choice
      selected={selected}
      leading={
        <CategoryIcon icon={usual?.icon ?? null} color={usual?.color ?? null} />
      }
      label={habit.label}
      detail={usual?.name}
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
  /** Discs four a line (#1231), else rows. */
  tiles: boolean
  searching: boolean
  query: string
  /** The kind shown. */
  kind: TransactionKind
  /** What is filed is money in: an expense category is a refund's. */
  moneyIn: boolean
  value: string | null
  /** Every category of the kind A–Z, or the search's results. */
  results: readonly CategoryDto[]
  shownHabits: readonly CategoryHabit[]
  mostUsed: readonly CategoryDto[]
  byId: ReadonlyMap<string, CategoryDto>
  habitChosen: string | undefined
  onPick: (category: CategoryDto) => void
  onPickHabit: ((habit: CategoryHabit) => void) | undefined
  none:
    | { label: string; detail?: string; selected: boolean; onPick: () => void }
    | undefined
  footer: ReactNode
  /** « Nouvelle catégorie « … » », when the search names none. */
  create: { name: string; creating: boolean; onCreate: () => void } | null
}

/**
 * The picker's list (#396): « Habituels », « Les plus utilisées », then
 * every category, as rows; or as discs (#1231), the habits found among the
 * results.
 */
export function CategoryPickerList(props: CategoryPickerListProps) {
  const { tiles, searching, kind, moneyIn, value, shownHabits, none } = props
  const { habitChosen, byId } = props
  const isHabitChosen = (habit: CategoryHabit) =>
    habitChosen !== undefined &&
    searchable(habit.label) === searchable(habitChosen)
  const habitSelected = shownHabits.some(isHabitChosen)
  // A row, or a disc (#1231): the same choice either way.
  const Choice = tiles ? OptionTile : OptionRow
  const row = (category: CategoryDto, key: string) => (
    <Choice
      key={key}
      selected={!habitSelected && category.id === value}
      leading={<CategoryIcon icon={category.icon} color={category.color} />}
      label={category.name}
      detail={
        category.kind !== kind ? kindLabelOf(category.kind, moneyIn) : undefined
      }
      onClick={() => props.onPick(category)}
    />
  )
  const habitChoice = (habit: CategoryHabit) => (
    <HabitChoice
      key={`habit-${habit.label}`}
      Choice={Choice}
      habit={habit}
      usual={habit.categoryId ? byId.get(habit.categoryId) : undefined}
      selected={isHabitChosen(habit)}
      onPick={() => props.onPickHabit?.(habit)}
    />
  )
  const nothingFound = searching && nothingIn(props)
  return (
    <>
      <div role="radiogroup" aria-label="Catégorie">
        {shownHabits.length > 0 && !tiles && (
          <OptionGroup title="Habituels">
            {shownHabits.map(habitChoice)}
          </OptionGroup>
        )}
        {props.mostUsed.length > 0 && (
          <OptionGroup title="Les plus utilisées">
            {props.mostUsed.map((category) =>
              row(category, `used-${category.id}`),
            )}
          </OptionGroup>
        )}
        <OptionGroup
          title={searching ? 'Résultats' : 'Toutes les catégories'}
          layout={tiles ? 'tiles' : 'rows'}
          titleHidden={tiles && searching}
        >
          {props.results.map((category) => row(category, category.id))}
          {/* Discs (#1231): the habits found, in the same grid. */}
          {tiles && shownHabits.map(habitChoice)}
          {!searching && none && (
            <Choice
              selected={none.selected}
              leading={<CategoryIcon icon={null} color={null} />}
              label={none.label}
              detail={none.detail}
              onClick={none.onPick}
            />
          )}
        </OptionGroup>
        {nothingFound && (
          <p className="text-muted-foreground px-4 py-3 text-[15px]">
            Aucune catégorie « {props.query.trim()} ».
          </p>
        )}
        {!searching && props.footer}
      </div>
      {props.create && (
        <CreateRow kindLabel={kindLabelOf(kind, moneyIn)} {...props.create} />
      )}
    </>
  )
}
