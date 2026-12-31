import {
  CategoryIcon,
  ChoiceTiles,
  cn,
  fieldButtonSurface,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import type { ChoiceTileOption } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  ChevronRightIcon,
  TagIcon,
  Undo2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import {
  CategoryPickerList,
  pickerShortlists,
  searchable,
} from './CategoryPickerList'
import type { CategoryHabit } from './CategoryPickerList'
import { CategorySearch, DOCKED } from './CategorySearch'
import { manualSuggestionsQuery } from './queries'
import { EDITOR_STEADY_HEIGHT, editorSide } from '#/components/sheets'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import { pickableCategories } from '@capi/shared/categories'
import { kindChoices, REFUND_LABEL } from '@capi/shared/refunds'

/*
 * The kind and category picker (#396, the owner's « A. Tuiles »): the kinds
 * as tiles and a search, fixed at the top; under them the list that
 * scrolls: « Habituels » (usual labels with their category), « Les plus
 * utilisées », then every category of the kind, A–Z, one row each. A picker
 * for one kind has no tiles (#368: a categorized row has its category's
 * kind). Archived categories never show (`pickableCategories`), but the one
 * already chosen.
 */

/** A kind's tile, pastel like a category's: expense orange, income green, transfer blue. */
export const KIND_TILES: Record<
  TransactionKind,
  ChoiceTileOption<TransactionKind>
> = {
  expense: {
    value: 'expense',
    label: 'Dépense',
    icon: <ArrowUpRightIcon />,
    color: 'var(--chart-expense)',
  },
  income: {
    value: 'income',
    label: 'Revenu',
    icon: <ArrowDownLeftIcon />,
    color: 'var(--chart-income)',
  },
  transfer: {
    value: 'transfer',
    label: 'Virement',
    icon: <ArrowLeftRightIcon />,
    color: 'var(--chart-savings)',
  },
}

/**
 * Money in that gives back something paid (#1834): the expense categories,
 * under its own name. Never a category of its own.
 */
export const REFUND_TILE: ChoiceTileOption<TransactionKind> = {
  value: 'expense',
  label: REFUND_LABEL,
  icon: <Undo2Icon />,
  color: 'var(--chart-3)',
}

/** « Remboursement » whole down to 320px: its column as wide as its name. */
const REFUND_COLUMNS = {
  gridTemplateColumns: 'minmax(0, 1fr) minmax(max-content, 1fr) minmax(0, 1fr)',
}
const KIND_TILES_CLASS =
  'max-[359px]:[&_[data-slot=choice-tile]]:px-0.5 max-[359px]:[&_[data-slot=choice-tile]]:text-[13px]'

export type { CategoryHabit }

export interface CategoryPickerProps {
  categories: readonly CategoryDto[]
  /** The chosen category, or null. */
  value: string | null
  /** A category tapped (also one already chosen). */
  onPick: (categoryId: string) => void
  /** The kinds offered: one hides the tiles. All three by default. */
  kinds?: readonly TransactionKind[]
  /** What is filed is money in: « Remboursement » in place of « Dépense ». */
  moneyIn?: boolean
  /**
   * The kind shown, when the caller keeps it (the quick entry); otherwise
   * the picker starts on the chosen category's kind, else the first.
   */
  kind?: TransactionKind
  onKindChange?: (kind: TransactionKind) => void
  /** Under the tiles, fixed too (a transfer's « Sortie / Entrée »). */
  headerExtra?: ReactNode
  /** « Habituels »: usual labels with their category (the quick entry). */
  habits?: readonly CategoryHabit[]
  /** The label of the habit chosen, drawn chosen. */
  habitChosen?: string
  onPickHabit?: (habit: CategoryHabit) => void
  /** Shown first in « Les plus utilisées » (the envelopes). */
  preferred?: readonly string[]
  /** A row leaving it without a category (« Sans catégorie »). */
  none?: {
    label: string
    detail?: string
    selected: boolean
    onPick: () => void
  }
  /** Categories left out (the one being deleted). */
  exclude?: readonly string[]
  /**
   * « Nouvelle catégorie « … » » under a search that names no category
   * (#394): creates it with that name, in the kind shown.
   */
  onCreate?: (name: string, kind: TransactionKind) => void
  /** The category being created: its row waits. */
  creating?: boolean
  /** Focus the search at once (a computer; never on a phone). */
  autoFocusSearch?: boolean
  headerClassName?: string
  listClassName?: string
  /** After the list (not while searching): e.g. another kind (#398). */
  footer?: ReactNode
  /**
   * Discs four a line instead of rows (#1231, the owner's « A »): the
   * habits, then every category, no « Les plus utilisées » (the amount's
   * shortcuts show them); searching, the results only, untitled.
   */
  tiles?: boolean
}

/**
 * The picker: a fixed top (tiles, search) and the list that scrolls, as two
 * siblings: put it in a flex column of bounded height (a sheet), where the
 * list takes the rest (`data-sheet-scroll`: room for the keyboard).
 */
export function CategoryPicker({
  categories,
  value,
  onPick,
  kinds = TRANSACTION_KINDS,
  moneyIn = false,
  kind: kindProp,
  onKindChange,
  headerExtra,
  habits = [],
  habitChosen,
  onPickHabit,
  preferred = [],
  none,
  exclude = [],
  onCreate,
  creating = false,
  autoFocusSearch = false,
  headerClassName,
  listClassName,
  footer,
  tiles = false,
}: CategoryPickerProps) {
  const pickable = pickableCategories(categories, value).filter(
    (category) =>
      kinds.includes(category.kind) && !exclude.includes(category.id),
  )
  const chosen = pickable.find((category) => category.id === value)
  const offered = kindChoices(moneyIn, kinds)
  const [ownKind, setOwnKind] = useState<TransactionKind>(
    chosen?.kind ?? offered[0].kind,
  )
  const kind = kindProp ?? ownKind
  const setKind = (next: TransactionKind) => {
    setOwnKind(next)
    onKindChange?.(next)
  }
  const [query, setQuery] = useState('')
  const wanted = searchable(query)
  const searching = wanted !== ''
  const suggestions = useQuery({
    ...manualSuggestionsQuery(kind),
    enabled: !searching,
  })

  const byName = (a: CategoryDto, b: CategoryDto) =>
    a.name.localeCompare(b.name, 'fr')
  const ofKind = pickable.filter((category) => category.kind === kind)
  const byId = new Map(pickable.map((category) => [category.id, category]))
  const matches = (category: CategoryDto) =>
    searchable(category.name).includes(wanted)

  // Searching looks in every kind offered, the one shown first.
  const results = searching
    ? [
        ...ofKind.filter(matches).sort(byName),
        ...pickable
          .filter((category) => category.kind !== kind && matches(category))
          .sort(byName),
      ]
    : [...ofKind].sort(byName)

  // A name no category of the kind has yet (case and accents ignored).
  const newName = query.trim().replace(/\s+/g, ' ')
  const canCreate =
    onCreate !== undefined &&
    searching &&
    !ofKind.some((category) => searchable(category.name) === wanted)
  const create = () => {
    if (canCreate && !creating) onCreate(newName, kind)
  }

  const { shownHabits, mostUsed } = pickerShortlists({
    habits,
    preferred,
    mostUsedIds: suggestions.data?.categoryIds ?? [],
    byId,
    kind,
    wanted,
    tiles,
  })

  function pick(category: CategoryDto) {
    if (category.kind !== kind) setKind(category.kind)
    onPick(category.id)
  }

  return (
    <>
      <div
        data-slot="category-picker-top"
        className={cn(
          'shrink-0 space-y-3 px-4 pt-3 pb-3',
          DOCKED.top,
          headerClassName,
        )}
      >
        {offered.length > 1 && (
          <ChoiceTiles
            aria-label="Type"
            className={KIND_TILES_CLASS}
            style={
              moneyIn && offered.length === 3 ? REFUND_COLUMNS : undefined
            }
            options={offered.map((option) =>
              option.refund ? REFUND_TILE : KIND_TILES[option.kind],
            )}
            value={kind}
            onValueChange={setKind}
          />
        )}
        {headerExtra}
        <CategorySearch
          query={query}
          onQueryChange={setQuery}
          autoFocus={autoFocusSearch}
          onEnter={() => {
            if (searching && results.length > 0) pick(results[0])
            else create()
          }}
        />
      </div>
      <div data-sheet-scroll="" className={cn(DOCKED.list, listClassName)}>
        <CategoryPickerList
          tiles={tiles}
          searching={searching}
          query={query}
          kind={kind}
          moneyIn={moneyIn}
          value={value}
          results={results}
          shownHabits={shownHabits}
          mostUsed={mostUsed}
          byId={byId}
          habitChosen={habitChosen}
          onPick={pick}
          onPickHabit={onPickHabit}
          none={none}
          footer={footer}
          create={
            canCreate ? { name: newName, creating, onCreate: create } : null
          }
        />
      </div>
    </>
  )
}

type PickerSheetProps = Omit<CategoryPickerProps, 'autoFocusSearch'> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
}

/**
 * The picker in its own panel (a field's), from the bottom on a phone, a
 * centred modal elsewhere: a tap picks and closes it.
 */
export function CategoryPickerSheet({
  open,
  onOpenChange,
  title,
  description,
  onPick,
  none,
  ...props
}: PickerSheetProps) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={cn('gap-0', EDITOR_STEADY_HEIGHT)}
      >
        <SheetBar title={title} description={description} />
        <CategoryPicker
          {...props}
          autoFocusSearch={!isMobile}
          onPick={(categoryId) => {
            onOpenChange(false)
            onPick(categoryId)
          }}
          none={
            none && {
              ...none,
              onPick: () => {
                onOpenChange(false)
                none.onPick()
              },
            }
          }
        />
      </SheetContent>
    </Sheet>
  )
}

/**
 * A category as a field: the chosen one (icon and name) or the placeholder,
 * opening the picker in its own panel.
 */
export function CategoryField({
  categories,
  value,
  onPick,
  label,
  placeholder = 'Choisir une catégorie',
  sheetTitle,
  sheetDescription,
  kinds,
  moneyIn,
  exclude,
  preferred,
  none,
  id,
  disabled,
  invalid,
  className,
}: {
  categories: readonly CategoryDto[]
  value: string | null
  onPick: (categoryId: string) => void
  /** Accessible name (« Catégorie de la part 1 »), also the panel's title. */
  label: string
  placeholder?: string
  sheetTitle?: string
  sheetDescription?: string
  kinds?: readonly TransactionKind[]
  /** « Remboursement » in place of « Dépense ». */
  moneyIn?: boolean
  exclude?: readonly string[]
  /** Shown first in « Les plus utilisées ». */
  preferred?: readonly string[]
  /** « Sans catégorie »: its row in the panel, and the field's text. */
  none?: {
    label: string
    detail?: string
    selected: boolean
    onPick: () => void
  }
  id?: string
  disabled?: boolean
  invalid?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const chosen = categories.find((category) => category.id === value)
  const text = chosen?.name ?? (none?.selected ? none.label : placeholder)
  return (
    <>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label} : ${text}`}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          // A field's glass hollow (#507), lit while its list is open
          fieldButtonSurface,
          (chosen || none?.selected) && 'field-filled',
          open && 'field-focus',
          'flex h-9 w-full min-w-0 items-center gap-2 px-2.5 text-left text-base md:text-sm',
          'disabled:pointer-events-none',
          className,
        )}
      >
        {chosen ? (
          <CategoryIcon icon={chosen.icon} color={chosen.color} size="sm" />
        ) : (
          <TagIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        )}
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            !chosen && !none?.selected && 'text-muted-foreground',
          )}
        >
          {text}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
      <CategoryPickerSheet
        open={open}
        onOpenChange={setOpen}
        title={sheetTitle ?? label}
        description={sheetDescription}
        categories={categories}
        value={value}
        onPick={onPick}
        kinds={kinds}
        moneyIn={moneyIn}
        exclude={exclude}
        preferred={preferred}
        none={none}
      />
    </>
  )
}
