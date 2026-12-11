import { Button, cn } from '@capi/ui'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, TagIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AmountField } from '#/components/amount/AmountField'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '#/components/budget/amount'
import { CategoryAvatar } from '#/components/categories/category-icons'
import {
  expenseAmountError,
  ManualTransactionSheet,
} from '#/components/expenses/ManualTransactionSheet'
import { formatCalendarDate } from '#/lib/money'
import { Amount } from './Amount'
import { CategoryMenu } from './CategoryMenu'
import type { TransactionChanges } from './changes'
import {
  accountLabel,
  counterpartLabel,
  displayLabel,
  secondaryLabel,
} from './labels'
import {
  PrepaidSuggestionButtonIfOn,
  prepaidSuggestionText,
} from '#/components/subscriptions/PrepaidSuggestionButton'
import type { TransactionEditActions } from './edit-options'
import { AccountCornerBadge, RowFlags, useAccountTypes } from './row-flags'

/**
 * Columns once the page is ≥ 36rem wide (rems of the 22px root, container
 * query on the page): selection, label, category, amount; the account gets
 * its own column from 42rem, when it is shown at all (#266).
 */
const ROW_COLUMNS =
  '@xl:grid @xl:grid-cols-[2rem_minmax(0,1fr)_11rem_7.5rem] @xl:items-center @xl:gap-3'
const ROW_COLUMNS_WITH_ACCOUNT =
  '@2xl:grid-cols-[2rem_minmax(0,1fr)_11rem_8rem_7.5rem]'
/**
 * The same with « Valider » last, while « À revoir » is filtered (#322),
 * after « Prépayé 12 mois ? » on a large debit (#439).
 */
const REVIEW_ROW_COLUMNS =
  '@xl:grid-cols-[2rem_minmax(0,1fr)_11rem_7.5rem_8.5rem]'
const REVIEW_ROW_COLUMNS_WITH_ACCOUNT =
  '@2xl:grid-cols-[2rem_minmax(0,1fr)_11rem_8rem_7.5rem_8.5rem]'
/**
 * The review action: a 36px icon on narrow pages (its touch area stays
 * 44px), its name beside the icon in the wide row (#684, the owner: 44px
 * keys looked too big beside the row).
 */
const REVIEW_ACTION = 'size-[36px] p-0 @xl:size-auto @xl:pr-2 @xl:pl-1.5'
const REVIEW_ACTION_TEXT = 'sr-only @xl:not-sr-only'

/** What the row's editor applies (#398): `TransactionEditActions`. */
export type TransactionRowActions = TransactionEditActions

interface TransactionRowProps extends TransactionRowActions {
  item: TransactionDto
  categories: readonly CategoryDto[]
  selected?: boolean
  /**
   * Selects the row (its category icon is a checkbox); without it the row
   * cannot be selected (a short list with no bulk actions).
   */
  onSelectedChange?: (selected: boolean) => void
  /** Show the date in the row (lists not grouped by day). */
  showDate?: boolean
  /** Show the account (more than one open account, list not filtered to one). */
  showAccount?: boolean
  /**
   * The list is filtered on « À revoir » (#322): a row to review ends with
   * « Valider » (it keeps its category), or, without a category, on phones,
   * « Classer » (the editor opens on the categories).
   */
  onValidate?: () => void
}

/** Names of a split's categories, or the category of the row. */
function categoryText(item: TransactionDto): string | null {
  if (item.splits.length > 0) {
    return [...new Set(item.splits.map((part) => part.category.name))].join(
      ', ',
    )
  }
  return item.category?.name ?? null
}

function InlineAmount({
  item,
  onSave,
  onDone,
}: {
  item: TransactionDto
  onSave: (amountCents: number) => Promise<boolean>
  onDone: () => void
}) {
  const [value, setValue] = useState(centsToInput(Math.abs(item.amountCents)))
  const [error, setError] = useState<string | null>(null)
  const name = displayLabel(item)
  return (
    <form
      className="flex justify-end"
      onSubmit={(event) => {
        event.preventDefault()
        const invalid = expenseAmountError(value)
        if (invalid) {
          setError(invalid)
          return
        }
        const cents = parseEurosToCents(value)!
        onDone()
        if (cents !== Math.abs(item.amountCents)) void onSave(cents)
      }}
    >
      <AmountField
        groupClassName="w-full"
        autoFocus
        aria-label={`Montant de ${name}`}
        aria-invalid={error !== null}
        title={error ?? 'Entrée pour enregistrer, Échap pour annuler'}
        className="text-right"
        value={value}
        onValueChange={(typed) => {
          setValue(typed)
          setError(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onDone()
          }
        }}
        onBlur={onDone}
      />
    </form>
  )
}

/**
 * One transaction (#266): the category's icon (which selects the row), one
 * label, the category, the account when it helps, small flag icons and the
 * amount. Stacked on narrow pages, in columns on wide ones. Activating the
 * label opens its editor (#398: the four steps of adding one, filled in,
 * `ManualTransactionSheet`); on wide pages the category is picked in the
 * row, as is the amount of a transaction entered by hand.
 */
export function TransactionRow({
  item,
  categories,
  selected = false,
  onSelectedChange,
  onChange,
  onUpdateManual,
  onSave,
  showDate = false,
  showAccount = true,
  onValidate,
}: TransactionRowProps) {
  const [open, setOpen] = useState(false)
  const [openOn, setOpenOn] = useState<'options' | 'category'>('options')
  const [editingAmount, setEditingAmount] = useState(false)
  const amountButton = useRef<HTMLButtonElement>(null)
  const name = displayLabel(item)
  const raw = secondaryLabel(item)
  const category = categoryText(item)
  const transfer = item.kind === 'transfer'
  const accountTypes = useAccountTypes()
  // A transfer linked to its other account (#296).
  const link = transfer && item.counterpartAccountName !== null
  const LinkArrow = item.amountCents < 0 ? ArrowRightIcon : ArrowLeftIcon

  // Leaving the amount edit hands the focus back to its button.
  const wasEditing = useRef(editingAmount)
  useEffect(() => {
    if (wasEditing.current && !editingAmount) amountButton.current?.focus()
    wasEditing.current = editingAmount
  }, [editingAmount])

  function change(changes: TransactionChanges) {
    // A new category offers a rule above the list: get out of the way.
    if (changes.categoryId !== undefined) setOpen(false)
    onChange(changes)
  }

  const triggerButton = (
    <button
      type="button"
      aria-label={`Modifier ${name}`}
      aria-haspopup="dialog"
      className="hover:bg-muted/50 focus-visible:ring-ring/50 min-w-0 flex-1 rounded-lg px-1.5 py-1.5 text-left outline-none focus-visible:ring-[3px]"
      onClick={() => {
        setOpenOn('options')
        setOpen(true)
      }}
    >
      {/*
       * Always two lines (#512, the owner's « tout le temps sur 2 lignes »):
       * the label on one line, cut with « … », and the amount beside it.
       */}
      <span className="flex min-w-0 items-baseline justify-between gap-x-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {name}
        </span>
        <Amount
          cents={item.amountCents}
          transfer={transfer}
          icon={false}
          className={cn(
            'shrink-0 text-sm @xl:hidden',
            // A row to review keeps the label's room for its actions: its
            // amount goes to line 2 on a phone (#684).
            onValidate && '@max-[360px]:hidden',
          )}
        />
      </span>
      {/*
       * Line 2: the account (« Compte courant → PEA » for a linked
       * transfer), the category only when no account is shown (its icon
       * says it otherwise), then the flags, right-aligned under the amount.
       */}
      <span className="text-muted-foreground mt-0.5 flex h-[1.1rem] min-w-0 items-center gap-x-1.5 text-xs">
        {showDate && (
          <time
            dateTime={item.bookingDate}
            className="shrink-0 whitespace-nowrap"
          >
            {formatCalendarDate(item.bookingDate)}
          </time>
        )}
        <span
          className={cn(
            'min-w-0 truncate @xl:hidden',
            (showAccount || link) && 'sr-only',
            category === null && 'italic',
          )}
        >
          {category ?? 'Sans catégorie'}
        </span>
        {(showAccount || link) && (
          <span
            className={cn(
              'min-w-0 truncate',
              // The other account of a transfer gets the room first.
              link ? 'shrink-[3]' : 'shrink',
              // Wide pages show the account in its column from 42rem.
              !link && '@2xl:hidden',
            )}
          >
            {accountLabel(item)}
          </span>
        )}
        {link && (
          <span className="inline-flex min-w-0 shrink items-center gap-1">
            <LinkArrow className="size-[0.6rem] shrink-0" aria-hidden="true" />
            <span className="truncate">
              <span className="sr-only">
                {`Virement interne, ${counterpartLabel(item)} `}
              </span>
              {item.counterpartAccountName}
            </span>
          </span>
        )}
        {raw && (
          <span className="hidden min-w-0 shrink-[2] truncate @xl:inline">
            {raw}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-1 pl-1 empty:hidden">
          <RowFlags item={item} />
          {/* Filtered on « À revoir », every row is: no badge (#322). */}
          {item.needsReview && !onValidate && (
            <span className="bg-warning text-warning-foreground rounded-full px-1.5 text-[0.62rem] font-medium whitespace-nowrap">
              À revoir
            </span>
          )}
          {/* What the action beside « Valider » answers (#439). */}
          {item.needsReview && onValidate && item.prepaidSuggestion && (
            // On a phone the calendar key says it (its label and title):
            // line 2 holds the amount there (#684).
            <span className="text-foreground bg-glass-fill rounded-full px-1.5 text-[0.62rem] font-medium whitespace-nowrap @max-[360px]:hidden">
              {prepaidSuggestionText(item)}
            </span>
          )}
          {onValidate && (
            <Amount
              cents={item.amountCents}
              transfer={transfer}
              icon={false}
              className="hidden text-xs @max-[360px]:inline-flex"
            />
          )}
        </span>
      </span>
    </button>
  )

  const avatar = (
    <CategoryAvatar
      category={
        item.splits.length > 0
          ? 'split'
          : item.category && {
              color: item.category.color,
              icon: item.category.icon,
            }
      }
      selected={selected}
      review={item.needsReview}
    />
  )
  // The account's type on the tile's corner (#512), when the row has one.
  const accountType =
    item.accountId === null ? undefined : accountTypes.get(item.accountId)
  const tile = (
    <span className="relative">
      {avatar}
      {accountType && !selected && <AccountCornerBadge type={accountType} />}
    </span>
  )

  return (
    <li
      className={cn(
        'flex items-center gap-1 px-1 py-0.5',
        ROW_COLUMNS,
        showAccount && ROW_COLUMNS_WITH_ACCOUNT,
        onValidate && REVIEW_ROW_COLUMNS,
        onValidate && showAccount && REVIEW_ROW_COLUMNS_WITH_ACCOUNT,
      )}
      data-selected={selected || undefined}
      aria-label={name}
    >
      {onSelectedChange ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Sélectionner ${name}`}
          title={selected ? 'Désélectionner' : 'Sélectionner'}
          onClick={() => onSelectedChange(!selected)}
          className="focus-visible:ring-ring/50 relative flex size-8 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px]"
        >
          {tile}
        </button>
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center">
          {tile}
        </span>
      )}
      {triggerButton}
      {/* The editor (#398): the same four steps as adding one. */}
      <ManualTransactionSheet
        open={open}
        onOpenChange={setOpen}
        item={item}
        startOnCategory={openOn === 'category'}
        actions={{
          onChange: change,
          onUpdateManual,
          onSave,
        }}
      />

      {/* Wide pages: the category, picked in place. */}
      <span className="hidden min-w-0 @xl:block">
        {item.splits.length > 0 ? (
          <span
            className="text-muted-foreground block truncate px-1.5 text-sm"
            title={category ?? undefined}
          >
            {category}
          </span>
        ) : (
          <CategoryMenu
            categories={categories}
            value={item.categoryId}
            onChange={(categoryId) => change({ categoryId })}
            label={`Catégorie de ${name}`}
          />
        )}
      </span>
      {showAccount && (
        <span
          className="text-muted-foreground hidden truncate text-xs @2xl:block"
          title={accountLabel(item)}
        >
          {accountLabel(item)}
        </span>
      )}
      <span className="hidden text-right text-sm @xl:block">
        {editingAmount && item.manual ? (
          <InlineAmount
            item={item}
            onSave={(amountCents) => onUpdateManual({ amountCents })}
            onDone={() => setEditingAmount(false)}
          />
        ) : item.manual ? (
          <button
            ref={amountButton}
            type="button"
            className="hover:bg-muted/50 rounded-md px-1 py-0.5"
            aria-label={`Modifier le montant de ${name}`}
            title="Modifier le montant"
            onClick={() => setEditingAmount(true)}
          >
            <Amount cents={item.amountCents} transfer={transfer} />
          </button>
        ) : (
          <Amount cents={item.amountCents} transfer={transfer} />
        )}
      </span>

      {onValidate && (
        <span className="flex shrink-0 justify-end gap-2 @xl:gap-1">
          {item.needsReview && (
            <PrepaidSuggestionButtonIfOn
              item={item}
              name={name}
              className="size-[36px] @xl:size-8"
            />
          )}
          {item.needsReview && item.categoryId !== null && (
            <Button
              size="sm"
              variant="success"
              outline
              iconStart={<CheckIcon />}
              aria-label={`Valider ${name}`}
              title="Garder la catégorie et sortir de « À revoir »"
              className={REVIEW_ACTION}
              onClick={onValidate}
            >
              <span className={REVIEW_ACTION_TEXT}>Valider</span>
            </Button>
          )}
          {item.needsReview && item.categoryId === null && (
            // Wide pages pick the category in its column.
            <Button
              size="sm"
              variant="secondary"
              outline
              iconStart={<TagIcon />}
              aria-label={`Classer ${name}`}
              title="Choisir une catégorie"
              className={cn(REVIEW_ACTION, '@xl:hidden')}
              onClick={() => {
                setOpenOn('category')
                setOpen(true)
              }}
            >
              <span className={REVIEW_ACTION_TEXT}>Classer</span>
            </Button>
          )}
        </span>
      )}
    </li>
  )
}
