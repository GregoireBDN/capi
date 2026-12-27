import { Button, cn } from '@capi/ui'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, TagIcon } from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { TransactionEditor } from './editor-slot'
import { formatCalendarDate } from '@capi/shared/money'
import { Amount } from './Amount'
import type { TransactionChanges } from './changes'
import {
  accountLabel,
  counterpartLabel,
  displayLabel,
  secondaryLabel,
} from '@capi/shared/transaction-labels'
import {
  PrepaidSuggestionButtonIfOn,
  PrepaidSuggestionPillIfOn,
} from '#/components/subscriptions'
import type { TransactionEditActions } from './edit-options'
import { AccountCornerBadge, RowFlags, useAccountTypes } from './row-flags'
import { useLongPress } from './use-long-press'

/**
 * Once the page is ≥ 36rem wide (rems of the 22px root, container query on
 * the page): the same two lines as a phone (the owner's « B · Deux lignes »,
 * 2026-12-26), the amount in a column of its own, and « Valider » last
 * while « À revoir » is filtered (#322).
 */
const ROW_COLUMNS =
  '@xl:grid @xl:grid-cols-[2rem_minmax(0,1fr)_7.5rem] @xl:items-center @xl:gap-x-3'
const REVIEW_ROW_COLUMNS = '@xl:grid-cols-[2rem_minmax(0,1fr)_7.5rem_8.5rem]'
/**
 * The review action: a 36px icon on narrow pages (its touch area stays
 * 44px), its name beside the icon in the wide row (#684, the owner: 44px
 * keys looked too big beside the row).
 */
const REVIEW_ACTION = 'size-[36px] p-0 @xl:size-auto @xl:pr-2 @xl:pl-1.5'
const REVIEW_ACTION_TEXT = 'sr-only @xl:not-sr-only'

/**
 * A row the bank did not send (typed by hand, or « Prévu ») is not white
 * like a statement's rows: the page's grey, as if hollowed in the card.
 */
const MANUAL_ROW = 'bg-background'
/**
 * The pointer over a row shades the whole row (the owner, 2026-12-26: a
 * block under the text alone read oddly), a tone under the grey of a row
 * typed by hand.
 */
const ROW_HOVER = 'hover:bg-muted relative rounded-[0.9rem] transition-colors'
/**
 * A ticked row is pale blue, over the hover and over the grey of a row typed
 * by hand (the owner, 2026-12-27: grey read as « typed by hand »).
 */
const SELECTED_ROW =
  'data-selected:bg-primary/10 data-selected:hover:bg-primary/10'
/** The row's one control covers the whole row. */
/** While selecting, a row not ticked yet shows an empty ring on its icon. */
const TICK_RING =
  'bg-card ring-muted-foreground/60 absolute -right-1 -bottom-1 size-[0.8rem] rounded-full ring-2 ring-inset'
const ROW_TARGET = 'after:absolute after:inset-0 after:rounded-[0.9rem]'

/** The row's `li`, grey when the bank did not send it. */
function RowItem({
  item,
  selected,
  className,
  children,
  ...press
}: ComponentProps<'li'> & { item: TransactionDto; selected: boolean }) {
  return (
    <li
      {...press}
      className={cn(
        className,
        ROW_HOVER,
        item.manual && MANUAL_ROW,
        SELECTED_ROW,
      )}
      data-selected={selected || undefined}
      data-manual={item.manual || undefined}
      aria-label={displayLabel(item)}
    >
      {children}
    </li>
  )
}

/** What the row's editor applies (#398): `TransactionEditActions`. */
export type TransactionRowActions = TransactionEditActions

interface TransactionRowProps extends TransactionRowActions {
  item: TransactionDto
  selected?: boolean
  /**
   * The list is being selected: a tap ticks the row instead of opening it.
   * Without `onSelectedChange` the row cannot be selected (a short list
   * with no bulk actions).
   */
  selecting?: boolean
  onSelectedChange?: (selected: boolean) => void
  /** A long press on the row: start selecting with it. */
  onSelectStart?: () => void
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

/**
 * One transaction (#266, then the owner's « B · Deux lignes », 2026-12-26):
 * the category's icon, the label, under it the category and the account
 * when it helps, the flags and the amount. The row is one control (his
 * rule: nothing is edited piece by piece in the row): a tap opens its
 * editor (#398, `ManualTransactionSheet`), a long press starts selecting,
 * and while selecting a tap ticks it.
 */
export function TransactionRow({
  item,
  selected = false,
  selecting = false,
  onSelectedChange,
  onSelectStart,
  onChange,
  onUpdateManual,
  onSave,
  showDate = false,
  showAccount = true,
  onValidate,
}: TransactionRowProps) {
  const [open, setOpen] = useState(false)
  const [openOn, setOpenOn] = useState<'options' | 'category'>('options')
  const name = displayLabel(item)
  const raw = secondaryLabel(item)
  const category = categoryText(item)
  const transfer = item.kind === 'transfer'
  const accountTypes = useAccountTypes()
  // A transfer linked to its other account (#296).
  const link = transfer && item.counterpartAccountName !== null
  const press = useLongPress(selecting ? undefined : onSelectStart)
  const ticking = selecting && onSelectedChange !== undefined
  const LinkArrow = item.amountCents < 0 ? ArrowRightIcon : ArrowLeftIcon

  function change(changes: TransactionChanges) {
    // A new category offers a rule above the list: get out of the way.
    if (changes.categoryId !== undefined) setOpen(false)
    onChange(changes)
  }

  const triggerButton = (
    <button
      type="button"
      role={ticking ? 'checkbox' : undefined}
      aria-checked={ticking ? selected : undefined}
      aria-label={ticking ? `Sélectionner ${name}` : `Modifier ${name}`}
      aria-haspopup={ticking ? undefined : 'dialog'}
      className={cn(
        'focus-visible:ring-ring/50 grid min-w-0 flex-1 touch-manipulation grid-cols-[minmax(0,1fr)_auto] gap-x-2 rounded-lg px-1.5 py-1.5 text-left outline-none select-none focus-visible:ring-[3px] @xl:col-start-2 @xl:row-start-1',
        ROW_TARGET,
      )}
      onClick={() => {
        // The click that ends a long press already ticked the row.
        if (press.consume()) return
        if (ticking) return onSelectedChange(!selected)
        setOpenOn('options')
        setOpen(true)
      }}
    >
      {/*
       * Always two lines (#512, the owner's « tout le temps sur 2 lignes »):
       * the label on one line, cut with « … », and the amount beside it.
       */}
      <span className="col-span-2 flex min-w-0 items-baseline justify-between gap-x-2 @xl:col-span-1">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {name}
        </span>
        <Amount
          cents={item.amountCents}
          transfer={transfer}
          icon={false}
          className={cn(
            'shrink-0 text-sm font-semibold @xl:hidden',
            // A row to review keeps the label's room for its actions: its
            // amount goes to line 2 on a phone (#684).
            onValidate && '@max-[360px]:hidden',
          )}
        />
      </span>
      {/*
       * Line 2: the category (the owner's « A · La catégorie », 2026-12-15),
       * then the account on wide pages, or « Compte courant → PEA » for a
       * linked transfer. The flags sit at its end under the amount, or, on
       * wide pages, beside the two lines with their names (2026-12-26).
       */}
      <span className="text-muted-foreground col-start-1 mt-0.5 flex h-[1.1rem] min-w-0 items-center gap-x-1.5 text-xs">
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
            'min-w-0 truncate',
            link && 'sr-only',
            category === null && 'italic',
          )}
        >
          {category ?? 'Sans catégorie'}
        </span>
        {showAccount && !link && (
          <span className="sr-only @xl:not-sr-only @xl:min-w-0 @xl:shrink-[2] @xl:truncate">
            <span aria-hidden="true" className="mr-1.5">
              ·
            </span>
            {accountLabel(item)}
          </span>
        )}
        {link && (
          <span className="min-w-0 shrink-[3] truncate">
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
          <span className="hidden min-w-0 shrink-[3] truncate @2xl:inline">
            {raw}
          </span>
        )}
      </span>
      <span className="mt-0.5 flex shrink-0 items-center gap-1 self-center pl-1 empty:hidden @xl:row-span-2 @xl:row-start-1 @xl:col-start-2 @xl:mt-0 @xl:gap-1.5">
        <RowFlags item={item} />
        {/* Filtered on « À revoir », every row is: no badge (#322). */}
        {item.needsReview && !onValidate && (
          <span className="bg-warning text-warning-foreground rounded-full px-1.5 text-[0.62rem] font-medium whitespace-nowrap">
            À revoir
          </span>
        )}
        {/* What the action beside « Valider » answers (#439). */}
        {item.needsReview && onValidate && item.prepaidSuggestion && (
          <PrepaidSuggestionPillIfOn item={item} />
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
      className="size-8 [&_svg]:size-[0.95rem]"
    />
  )
  // The account's type on the tile's corner (#512), when the row has one.
  const accountType =
    item.accountId === null ? undefined : accountTypes.get(item.accountId)
  const tile = (
    <span className="relative">
      {avatar}
      {accountType && !ticking && <AccountCornerBadge type={accountType} />}
      {ticking && !selected && <span aria-hidden className={TICK_RING} />}
    </span>
  )

  return (
    <RowItem
      className={cn(
        'flex items-center gap-1.5 px-1 py-1',
        ROW_COLUMNS,
        onValidate && REVIEW_ROW_COLUMNS,
      )}
      item={item}
      selected={selected}
      {...press.handlers}
    >
      <span className="flex size-8 shrink-0 items-center justify-center @xl:col-start-1 @xl:row-start-1">
        {tile}
      </span>
      {triggerButton}
      {/* The editor (#398): the same four steps as adding one. */}
      <TransactionEditor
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

      <span className="col-start-3 row-start-1 hidden text-right text-sm @xl:block">
        <Amount cents={item.amountCents} transfer={transfer} />
      </span>

      {onValidate && (
        <span className="relative z-10 flex shrink-0 justify-end gap-2 @xl:col-start-4 @xl:row-start-1 @xl:gap-1">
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
            <Button
              size="sm"
              variant="secondary"
              outline
              iconStart={<TagIcon />}
              aria-label={`Classer ${name}`}
              title="Choisir une catégorie"
              className={REVIEW_ACTION}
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
    </RowItem>
  )
}
