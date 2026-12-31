import {
  CategoryIcon,
  cn,
  OptionGroup,
  OptionRow,
  SearchField,
  SETTING_GROUP_CLASS,
} from '@capi/ui'
import type { FilterValue } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowDownUpIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  CircleHelpIcon,
  LandmarkIcon,
  TagIcon,
  Undo2Icon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  AccountDto,
  AccountType,
  CategoryDto,
  TransactionSort,
} from '#/api/types.gen'
import {
  KIND_GROUP_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { KIND_TILES, REFUND_COLOR } from '#/components/categories'
import {
  KIND_FILTER_LABELS,
  KIND_FILTERS,
  SORT_LABELS,
  SORTS,
  UNCATEGORIZED,
} from '@capi/shared/transaction-search'
import type { KindFilter } from '@capi/shared/transaction-search'

/*
 * The lists of Opérations' filters (#406): the same rows in a computer's
 * popover and in the phone's « Filtres » sheet, each value with its own
 * icon (the account's type badge, the category's icon, the kind's arrow).
 */

/** The filters that open a list, by their search param. */
export type ListFilter = 'account' | 'category' | 'kind'

/** What each list filter is: its name, its icon, « all ». */
export const LIST_FILTERS: Record<
  ListFilter,
  { label: string; icon: LucideIcon; all: string; empty: string }
> = {
  account: {
    label: 'Compte',
    icon: LandmarkIcon,
    all: 'Tous les comptes',
    empty: 'Tous',
  },
  category: {
    label: 'Catégorie',
    icon: TagIcon,
    all: 'Toutes les catégories',
    empty: 'Toutes',
  },
  kind: {
    label: 'Type',
    icon: ArrowDownUpIcon,
    all: 'Tous les types',
    empty: 'Tous',
  },
}

const KIND_ICONS: Record<KindFilter, LucideIcon> = {
  expense: ArrowUpRightIcon,
  income: ArrowDownLeftIcon,
  refund: Undo2Icon,
  transfer: ArrowLeftRightIcon,
}

/** Sizes of the badges: small in a control, a row's in a list. */
const BADGE = {
  sm: { tile: 'size-[1.15rem]', glyph: 'size-[0.7rem]' },
  md: { tile: 'size-7', glyph: 'size-[0.85rem]' },
} as const

/** An account's type badge (the account lists' icon and colour). */
export function AccountTypeBadge({
  type,
  size = 'md',
}: {
  type: AccountType
  size?: 'sm' | 'md'
}) {
  const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[type]
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full',
        BADGE[size].tile,
        className,
      )}
    >
      <Icon className={BADGE[size].glyph} />
    </span>
  )
}

const kindColor = (kind: KindFilter) =>
  kind === 'refund' ? REFUND_COLOR : KIND_TILES[kind].color

/** A kind's arrow on a tile of its #396 colour. */
function KindBadge({
  kind,
  size = 'md',
}: {
  kind: KindFilter
  size?: 'sm' | 'md'
}) {
  const Icon = KIND_ICONS[kind]
  const color = kindColor(kind) ?? 'var(--primary)'
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        BADGE[size].tile,
        size === 'sm' ? 'rounded-[0.3rem]' : 'rounded-lg',
      )}
      style={{
        color: `color-mix(in oklab, ${color} 82%, var(--foreground))`,
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
      }}
    >
      <Icon className={BADGE[size].glyph} />
    </span>
  )
}

/** A filter's own icon on a neutral tile (« Tous les comptes »). */
export function FilterBadge({
  icon: Icon,
  size = 'md',
}: {
  icon: LucideIcon
  size?: 'sm' | 'md'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'bg-muted text-muted-foreground inline-flex shrink-0 items-center justify-center',
        BADGE[size].tile,
        size === 'sm' ? 'rounded-[0.3rem]' : 'rounded-lg',
      )}
    >
      <Icon className={BADGE[size].glyph} />
    </span>
  )
}

/** A category's name in the filters, archived ones said so. */
function categoryName(category: CategoryDto): string {
  return category.archivedAt ? `${category.name} (archivée)` : category.name
}

/**
 * The chosen value of a list filter: its name, its own icon and colour;
 * none when the value is unknown (an account no longer listed).
 */
export function filterValue(
  key: ListFilter,
  value: string | undefined,
  accounts: readonly AccountDto[],
  categories: readonly CategoryDto[],
  size: 'sm' | 'md' = 'sm',
): FilterValue | undefined {
  if (value === undefined || value === '') return undefined
  if (key === 'account') {
    const account = accounts.find((item) => item.id === value)
    if (!account) return undefined
    return {
      label: account.name,
      icon: <AccountTypeBadge type={account.type} size={size} />,
      color: ACCOUNT_TYPE_ICONS[account.type].color,
    }
  }
  if (key === 'kind') {
    const kind = KIND_FILTERS.find((known) => known === value)
    if (!kind) return undefined
    return {
      label: KIND_FILTER_LABELS[kind],
      icon: <KindBadge kind={kind} size={size} />,
      color: kindColor(kind),
    }
  }
  if (value === UNCATEGORIZED)
    return {
      label: 'Sans catégorie',
      icon: (
        <CategoryIcon
          icon={null}
          color={null}
          fallback={CircleHelpIcon}
          size={size}
        />
      ),
    }
  const category = categories.find((item) => item.id === value)
  if (!category) return undefined
  return {
    label: categoryName(category),
    icon: (
      <CategoryIcon icon={category.icon} color={category.color} size={size} />
    ),
    color: category.color ?? undefined,
  }
}

/** Ignores case and accents ("energie" finds « Énergie »). */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

interface OptionsProps {
  value: string | undefined
  onPick: (value: string | undefined) => void
  accounts: readonly AccountDto[]
  categories: readonly CategoryDto[]
  /** In the phone's sheet: its groups are white cards on the panel (#1262). */
  inPanel?: boolean
}

/** A group's box: a white card in the sheet, nothing in a popover. */
const groupClass = (inPanel: boolean) =>
  cn('space-y-1', inPanel && SETTING_GROUP_CLASS)

/** The categories grouped by kind, under a search. */
function CategoryOptions({
  value,
  onPick,
  categories,
  inPanel = false,
}: Omit<OptionsProps, 'accounts'>) {
  const [query, setQuery] = useState('')
  const needle = fold(query.trim())
  const groups = TRANSACTION_KINDS.map((kind) => ({
    kind,
    rows: categories.filter(
      (category) =>
        category.kind === kind &&
        (needle === '' || fold(category.name).includes(needle)),
    ),
  })).filter((group) => group.rows.length > 0)
  const uncategorizedShown =
    needle === '' || fold('Sans catégorie').includes(needle)
  return (
    <div
      role="radiogroup"
      aria-label={`Choix : ${LIST_FILTERS.category.label}`}
      className={cn(inPanel && 'space-y-3')}
    >
      <div className={cn(!inPanel && 'px-3 pt-3 pb-1')}>
        <SearchField
          aria-label="Rechercher une catégorie"
          placeholder="Rechercher"
          value={query}
          onValueChange={setQuery}
          autoComplete="off"
        />
      </div>
      {uncategorizedShown && (
        <div className={groupClass(inPanel)}>
          {needle === '' && (
            <AllOption filter="category" value={value} onPick={onPick} />
          )}
          <OptionRow
            selected={value === UNCATEGORIZED}
            leading={
              <CategoryIcon
                icon={null}
                color={null}
                fallback={CircleHelpIcon}
              />
            }
            label="Sans catégorie"
            onClick={() => onPick(UNCATEGORIZED)}
          />
        </div>
      )}
      {groups.map((group) => (
        <OptionGroup
          key={group.kind}
          title={KIND_GROUP_LABELS[group.kind]}
          className={cn(inPanel && SETTING_GROUP_CLASS)}
        >
          {group.rows.map((category) => (
            <OptionRow
              key={category.id}
              selected={value === category.id}
              leading={
                <CategoryIcon icon={category.icon} color={category.color} />
              }
              label={categoryName(category)}
              onClick={() => onPick(category.id)}
            />
          ))}
        </OptionGroup>
      ))}
      {groups.length === 0 && !uncategorizedShown && (
        <p className="text-muted-foreground px-4 py-3 text-[15px]">
          Aucune catégorie ne correspond.
        </p>
      )}
    </div>
  )
}

/** « Tous … », first of a list: no filter. */
function AllOption({
  filter,
  value,
  onPick,
}: Pick<OptionsProps, 'value' | 'onPick'> & { filter: ListFilter }) {
  const meta = LIST_FILTERS[filter]
  return (
    <OptionRow
      selected={value === undefined}
      leading={<FilterBadge icon={meta.icon} />}
      label={meta.all}
      onClick={() => onPick(undefined)}
    />
  )
}

/**
 * The options of a list filter, as `OptionRow`s: « Tous … » first, then
 * the accounts with their badge, the kinds with their arrow, or the
 * categories grouped by kind with their icon, under a search.
 */
export function FilterOptionsList({
  filter,
  ...props
}: OptionsProps & { filter: ListFilter }) {
  if (filter === 'category') return <CategoryOptions {...props} />
  const { value, onPick, accounts, inPanel = false } = props
  return (
    <div
      role="radiogroup"
      aria-label={`Choix : ${LIST_FILTERS[filter].label}`}
      className={groupClass(inPanel)}
    >
      <AllOption filter={filter} value={value} onPick={onPick} />
      {filter === 'account'
        ? accounts.map((account) => (
            <OptionRow
              key={account.id}
              selected={value === account.id}
              leading={<AccountTypeBadge type={account.type} />}
              label={account.name}
              onClick={() => onPick(account.id)}
            />
          ))
        : KIND_FILTERS.map((kind) => (
            <OptionRow
              key={kind}
              selected={value === kind}
              leading={<KindBadge kind={kind} />}
              label={KIND_FILTER_LABELS[kind]}
              onClick={() => onPick(kind)}
            />
          ))}
    </div>
  )
}

/** The list's orders, in the phone's sheet; the first is the default. */
export function SortOptionsList({
  value = 'date_desc',
  onPick,
}: {
  value: TransactionSort | undefined
  onPick: (sort: TransactionSort | undefined) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Choix : Tri"
      className={groupClass(true)}
    >
      {SORTS.map((sort) => (
        <OptionRow
          key={sort}
          selected={value === sort}
          label={SORT_LABELS[sort]}
          onClick={() => onPick(sort === 'date_desc' ? undefined : sort)}
        />
      ))}
    </div>
  )
}
