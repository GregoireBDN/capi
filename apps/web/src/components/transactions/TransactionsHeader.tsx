import { PageHeader, PageTile } from '#/components/app-shell'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import { ALL_MONTHS, compactSearch } from '@capi/shared/transaction-search'
import type { TransactionKind } from '#/api/types.gen'
import {
  ArrowDownUpIcon,
  ArrowLeftRightIcon,
  BanknoteIcon,
  ReceiptIcon,
} from 'lucide-react'
import type { TransactionsSearch } from '@capi/shared/transaction-search'

/**
 * Opérations' title (Mouvements' only page since its « Résumé » left, the
 * owner, 2026-12-12) with its month, like Budget (E, 2026-12-15): the tab
 * bar's icon on a tile, the month under the title (« Toutes les dates » in
 * its picker), ‹ › at the end, off over every date; the « Ajouter … »
 * actions in the page's menu.
 */
export function TransactionsHeader({
  search,
  shownMonth,
  onSearchChange,
  onAdd,
}: {
  search: TransactionsSearch
  /** The month shown without one in the URL, kept out of it. */
  shownMonth: string
  onSearchChange: (next: TransactionsSearch) => void
  onAdd: (kind: TransactionKind) => void
}) {
  const allMonths = search.month === ALL_MONTHS
  const month = allMonths ? shownMonth : (search.month ?? shownMonth)
  const goTo = (target: string) =>
    onSearchChange(
      compactSearch({
        ...search,
        month: target === shownMonth ? undefined : target,
      }),
    )
  return (
    <PageHeader
      title="Opérations"
      leading={<PageTile icon={<ArrowLeftRightIcon />} />}
      description={
        <MonthTitleLabel
          month={month}
          onMonthChange={goTo}
          label={allMonths ? 'Toutes les dates' : undefined}
          allDates={{
            selected: allMonths,
            onSelect: () =>
              onSearchChange(compactSearch({ ...search, month: ALL_MONTHS })),
          }}
        />
      }
      trailing={
        <MonthTitleKeys month={month} onMonthChange={goTo} off={allMonths} />
      }
      actions={[
        {
          label: 'Ajouter une dépense',
          icon: <ReceiptIcon />,
          primary: true,
          onSelect: () => onAdd('expense'),
        },
        {
          label: 'Ajouter un revenu',
          icon: <BanknoteIcon />,
          onSelect: () => onAdd('income'),
        },
        {
          label: 'Ajouter un virement',
          icon: <ArrowDownUpIcon />,
          onSelect: () => onAdd('transfer'),
        },
      ]}
    />
  )
}
