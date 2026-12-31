import {
  CategoryIcon,
  cn,
  fieldButtonSurface,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { ChevronRightIcon, TagIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { CategoryPickerList, foundHabits } from './CategoryPickerList'
import type { CategoryHabit } from './CategoryPickerList'
import { CategorySearch, DOCKED } from './CategorySearch'
import { EDITOR_STEADY_HEIGHT, editorSide } from '#/components/sheets'
import { categorySections, searchable } from '@capi/shared/category-sections'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'

/*
 * The category picker, the same everywhere (#1834, the owner's « Rien à
 * choisir » and white tiles): a search, fixed at the top, then every
 * category as a tile, a section for each kind. The kind is never asked: a
 * categorized row has its category's (#368), and money in filed under
 * « Remboursement de… » is a refund. Archived categories never show, but
 * the one already chosen.
 */

export type { CategoryHabit }

export interface CategoryPickerProps {
  categories: readonly CategoryDto[]
  /** The chosen category, or null. */
  value: string | null
  /** A category tapped (also one already chosen). */
  onPick: (categoryId: string, category: CategoryDto) => void
  /** The kinds offered: one has no title. All three by default. */
  kinds?: readonly TransactionKind[]
  /** What is filed is money in: an expense category is a refund's. */
  moneyIn?: boolean
  /** Usual labels with their category, found by a search (the quick entry). */
  habits?: readonly CategoryHabit[]
  /** The label of the habit chosen, drawn chosen. */
  habitChosen?: string
  onPickHabit?: (habit: CategoryHabit) => void
  /** A tile leaving it without a category (« Sans catégorie »). */
  none?: { label: string; selected: boolean; onPick: () => void }
  /** Categories left out (the one being deleted). */
  exclude?: readonly string[]
  /**
   * « Nouvelle catégorie « … » » under a search that names no category
   * (#394): creates it with that name, in the kind tapped.
   */
  onCreate?: (name: string, kind: TransactionKind) => void
  /** The category being created: its row waits. */
  creating?: boolean
  /** Focus the search at once (a computer; never on a phone). */
  autoFocusSearch?: boolean
}

/** Opened on a category far down the list: scrolled to it, once. */
function useShownChosen(value: string | null) {
  const list = useRef<HTMLDivElement>(null)
  const first = useRef(value)
  useEffect(() => {
    if (first.current === null) return
    const chosen = list.current?.querySelector('[data-selected]')
    chosen?.scrollIntoView({ block: 'nearest' })
  }, [])
  return list
}

/**
 * The picker: a fixed top (the search) and the list that scrolls, as two
 * siblings: put it in a flex column of bounded height (a sheet), where the
 * list takes the rest (`data-sheet-scroll`: room for the keyboard).
 */
export function CategoryPicker({
  categories,
  value,
  onPick,
  kinds = TRANSACTION_KINDS,
  moneyIn = false,
  habits = [],
  habitChosen,
  onPickHabit,
  none,
  exclude = [],
  onCreate,
  creating = false,
  autoFocusSearch = false,
}: CategoryPickerProps) {
  const [query, setQuery] = useState('')
  const list = useShownChosen(value)
  const offered = categories.filter(({ id }) => !exclude.includes(id))
  const sections = categorySections(offered, { moneyIn, kinds, value, query })
  const results = sections.flatMap((section) => section.categories)

  // A name no category offered has yet (case and accents ignored).
  const wanted = searchable(query)
  const name = query.trim().replace(/\s+/g, ' ')
  const named = results.some((category) => searchable(category.name) === wanted)
  const create =
    onCreate && wanted !== '' && !named
      ? {
          name,
          kinds,
          creating,
          onCreate: (kind: TransactionKind) => onCreate(name, kind),
        }
      : null

  return (
    <>
      <div
        data-slot="category-picker-top"
        className={cn('shrink-0 px-4 pt-3 pb-1', DOCKED.top)}
      >
        <CategorySearch
          query={query}
          onQueryChange={setQuery}
          autoFocus={autoFocusSearch}
          onEnter={() => {
            if (wanted === '') return
            if (results.length > 0) onPick(results[0].id, results[0])
            // Several kinds: the row tapped says which.
            else if (create && !creating && kinds.length === 1)
              create.onCreate(kinds[0])
          }}
        />
      </div>
      <div ref={list} data-sheet-scroll="" className={DOCKED.list}>
        <CategoryPickerList
          sections={sections}
          titled={kinds.length > 1}
          query={query}
          value={value}
          habits={foundHabits(habits, query)}
          byId={new Map(offered.map((category) => [category.id, category]))}
          habitChosen={habitChosen}
          onPick={(category) => onPick(category.id, category)}
          onPickHabit={onPickHabit}
          none={none}
          create={create}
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
          onPick={(categoryId, category) => {
            onOpenChange(false)
            onPick(categoryId, category)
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
  /** An expense category is a refund's. */
  moneyIn?: boolean
  exclude?: readonly string[]
  /** « Sans catégorie »: its tile in the panel, and the field's text. */
  none?: CategoryPickerProps['none']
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
        none={none}
      />
    </>
  )
}
