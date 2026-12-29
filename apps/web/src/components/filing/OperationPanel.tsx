import { currentMonth, formatListDay, formatMonth } from '@capi/shared/calendar'
import type { Narrowed, PrintedReceipt } from '@capi/shared/receipt-operation'
import { formatShortDay } from '@capi/shared/statements'
import type { DayGroup } from '@capi/shared/transaction-changes'
import { displayLabel } from '@capi/shared/transaction-labels'
import {
  Button,
  CategoryIcon,
  cn,
  ItemRow,
  SearchField,
  Sheet,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon, CircleHelpIcon } from 'lucide-react'
import { useState } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import { MonthPickerPanel } from '#/components/month'
import {
  EditorHeader,
  HalfSheetContent,
  SheetScroll,
} from '#/components/sheets'
import { SectionTitle } from '#/components/shared'
import {
  Amount,
  DayHeading,
  FilterOptionsList,
} from '#/components/transactions'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useFindOperation } from './find-operation'

type Filter = keyof Narrowed
const TITLES: Record<Filter, string> = {
  month: 'Mois',
  category: 'Catégorie',
  account: 'Compte',
}

interface OperationPanelProps {
  /** What the document prints: the operations of the same amount first. */
  receipt?: PrintedReceipt
  onPick: (operation: TransactionDto) => void
}

/**
 * The operation a receipt goes with (#1647), a half panel: the one of the
 * amount it prints first, then the expenses by day, searched by name or by
 * amount and narrowed to a month, a category or an account (the owner,
 * 2026-12-29: « faudrait pouvoir filtrer »).
 */
export function OperationPanel({
  open,
  onOpenChange,
  ...props
}: OperationPanelProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <HalfSheetContent isMobile={isMobile} tall>
        <Finder {...props} />
      </HalfSheetContent>
    </Sheet>
  )
}

const SCROLL = 'space-y-4 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]'

function Finder({ receipt, onPick }: OperationPanelProps) {
  const [typed, setTyped] = useState('')
  const [narrowed, setNarrowed] = useState<Narrowed>({})
  const [filter, setFilter] = useState<Filter | null>(null)
  const { same, days, list } = useFindOperation({ typed, narrowed }, receipt)
  if (filter)
    return (
      <>
        <EditorHeader title={TITLES[filter]} onBack={() => setFilter(null)} />
        <SheetScroll className={SCROLL}>
          <Choices
            filter={filter}
            value={narrowed[filter]}
            onPick={(value) => {
              setNarrowed({ ...narrowed, [filter]: value })
              setFilter(null)
            }}
          />
        </SheetScroll>
      </>
    )
  return (
    <>
      <EditorHeader title="Quelle opération ?" />
      <div className="space-y-2.5 px-4 pt-1 pb-2.5">
        <SearchField
          value={typed}
          onValueChange={setTyped}
          placeholder="Nom ou montant"
          aria-label="Nom ou montant"
          autoComplete="off"
          maxLength={200}
        />
        <Pills narrowed={narrowed} onOpen={setFilter} />
      </div>
      <SheetScroll className={SCROLL}>
        {list.isError && (
          <LoadError error={list.error} onRetry={() => list.refetch()} />
        )}
        {same.length > 0 && (
          <section>
            <SectionTitle title="Même montant" />
            <Operations items={same} dated onPick={onPick} />
          </section>
        )}
        <Days days={days} found={list.isSuccess} onPick={onPick} />
        {list.hasNextPage && (
          <Button
            variant="secondary"
            fullWidth
            loading={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Voir plus
          </Button>
        )}
      </SheetScroll>
    </>
  )
}

/** What narrows the list, in sight: a pill turns blue with its choice. */
function Pills({
  narrowed,
  onOpen,
}: {
  narrowed: Narrowed
  onOpen: (filter: Filter) => void
}) {
  const accounts = useQuery(accountsQuery).data ?? []
  const categories = useQuery(categoriesQuery).data ?? []
  const { month, category, account } = narrowed
  const names: Partial<Record<Filter, string>> = {
    // This year's goes without saying.
    month:
      month && formatMonth(month).replace(` ${currentMonth().slice(0, 4)}`, ''),
    category:
      category &&
      (categories.find(({ id }) => id === category)?.name ?? 'Sans catégorie'),
    account: account && accounts.find(({ id }) => id === account)?.name,
  }
  return (
    <div className="-mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 py-1">
      {(Object.keys(TITLES) as Filter[]).map((filter) => {
        const value = names[filter]
        return (
          <button
            key={filter}
            type="button"
            aria-label={value ? `${TITLES[filter]} : ${value}` : TITLES[filter]}
            onClick={() => onOpen(filter)}
            className={cn(
              'flex h-[44px] grow items-center justify-center gap-1 rounded-full px-2.5 text-[15px] font-semibold whitespace-nowrap outline-none max-[360px]:gap-0.5 max-[360px]:px-1.5 max-[360px]:text-[14px]',
              'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
              value ? 'key-primary' : 'card-surface',
            )}
          >
            {value ?? TITLES[filter]}
            <ChevronDownIcon
              aria-hidden
              className="size-[16px]"
              strokeWidth={2.4}
            />
          </button>
        )
      })}
    </div>
  )
}

function Days({
  days,
  found,
  onPick,
}: {
  days: DayGroup<TransactionDto>[]
  found: boolean
  onPick: (item: TransactionDto) => void
}) {
  if (found && days.length === 0)
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        Rien trouvé
      </p>
    )
  return days.map((group) => (
    <section key={group.date}>
      <DayHeading
        group={{ ...group, hasTotal: false }}
        heading={formatListDay(group.date, true)}
      />
      <Operations items={group.items} onPick={onPick} />
    </section>
  ))
}

function Operations({
  items,
  dated = false,
  onPick,
}: {
  items: readonly TransactionDto[]
  /** Out of the days' order: each says its own. */
  dated?: boolean
  onPick: (item: TransactionDto) => void
}) {
  return (
    <div className="card-surface rounded-card px-1 py-1">
      {items.map((item) => {
        const { category } = item
        return (
          <ItemRow
            key={item.id}
            leading={
              <CategoryIcon
                icon={category?.icon ?? null}
                color={category?.color ?? null}
                fallback={CircleHelpIcon}
              />
            }
            title={displayLabel(item)}
            wrapTitle
            subtitle={
              <span className="block truncate">
                {dated
                  ? formatShortDay(item.bookingDate, currentMonth().slice(0, 4))
                  : (category?.name ?? 'Sans catégorie')}
              </span>
            }
            amount={<Amount cents={item.amountCents} />}
            chevron="none"
            onClick={() => onPick(item)}
          />
        )
      })}
    </div>
  )
}

/** One filter's choices, in the list's place. */
function Choices({
  filter,
  value,
  onPick,
}: {
  filter: Filter
  value?: string
  onPick: (value: string | undefined) => void
}) {
  const accounts = useQuery(accountsQuery).data ?? []
  const categories = useQuery(categoriesQuery).data ?? []
  const max = currentMonth()
  if (filter === 'month')
    return (
      <MonthPickerPanel
        open
        large
        month={value ?? max}
        max={max}
        onSelect={onPick}
        allDates={{
          selected: value === undefined,
          onSelect: () => onPick(undefined),
        }}
      />
    )
  return (
    <FilterOptionsList
      filter={filter}
      inPanel
      value={value}
      accounts={accounts}
      categories={categories.filter(({ kind }) => kind === 'expense')}
      onPick={onPick}
    />
  )
}
