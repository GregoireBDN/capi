import { useRegisterPageAction } from '#/components/app-shell'
import { AnswerFigure, Card, CardContent, EmptyState, Skeleton } from '@capi/ui'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { PencilLineIcon, ReceiptIcon, WalletCardsIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { ManualTransactionSheet } from '#/components/expenses'
import { Amount, transactionListQuery } from '#/components/transactions'
import { displayLabel } from '@capi/shared/transaction-labels'
import { ActionPill, SectionTitle, SeePill } from '#/components/shared'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'

/** Income category of the card's monthly credit (seeded, #298). */
const CREDIT_CATEGORY_SLUG = 'meal_vouchers'
/** Rows of « Opérations ». */
const LATEST_COUNT = 5

/**
 * A meal-voucher card (« Titres-restaurant », #298): everything on it is
 * entered by hand: its balance, from those transactions, then the latest of
 * them. The payment to add is the title's round key, the monthly credit at
 * the page's end.
 */
export function MealVoucherAccount({
  account,
  writable,
  paying,
  onPayingChange,
  onCorrectBalance,
}: {
  account: AccountDto
  writable: boolean
  /** A payment is being added. */
  paying: boolean
  onPayingChange: (paying: boolean) => void
  /** Opens the balance editor (a balance at a date, e.g. the card's app). */
  onCorrectBalance: () => void
}) {
  const [crediting, setCrediting] = useState(false)
  const categories = useQuery(categoriesQuery)
  const creditCategory = categories.data?.find(
    (category) =>
      category.slug === CREDIT_CATEGORY_SLUG &&
      category.kind === 'income' &&
      !category.archivedAt,
  )
  const latest = useInfiniteQuery(
    transactionListQuery({ accountId: account.id }, 'date_desc'),
  )
  const rows = latest.data?.pages[0]?.items.slice(0, LATEST_COUNT) ?? []
  // Once a month: at the page's end.
  useRegisterPageAction(
    writable
      ? {
          label: 'Ajouter un crédit',
          icon: <WalletCardsIcon />,
          onSelect: () => setCrediting(true),
        }
      : null,
  )

  return (
    <>
      {/* The balance on the page, the latest rows in a card (E, #1093). */}
      <AnswerFigure
        aria-label="Solde"
        label="Solde"
        value={
          account.balanceCents === null
            ? '—'
            : formatCents(account.balanceCents)
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-xs">
            {account.balanceDate === null
              ? 'Aucune opération pour l’instant.'
              : `Au ${formatCalendarDate(account.balanceDate)}, d’après les crédits et paiements saisis.`}
          </p>
          {writable && (
            <ActionPill
              icon={<PencilLineIcon aria-hidden />}
              label="Corriger le solde"
              onClick={onCorrectBalance}
            />
          )}
        </div>
      </AnswerFigure>

      <section
        aria-labelledby="voucher-latest-title"
        className="min-w-0 space-y-1.5"
      >
        <SectionTitle
          id="voucher-latest-title"
          title="Opérations"
          end={
            rows.length > 0 && (
              <SeePill
                label="Tout voir"
                to={ROUTES.transactions}
                search={{ account: account.id, month: ALL_MONTHS }}
              />
            )
          }
        />
        <Card className="py-3">
          <CardContent className="px-4">
            {latest.isPending ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                variant="inline"
                icon={<ReceiptIcon />}
                title="Pas encore d’opération"
              />
            ) : (
              <ul className="space-y-1">
                {rows.map((row) => (
                  <LatestRow key={row.id} row={row} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <ManualTransactionSheet
        open={paying || crediting}
        onOpenChange={(open) => {
          if (open) return
          onPayingChange(false)
          setCrediting(false)
        }}
        initialKind={crediting ? 'income' : 'expense'}
        initialAccountId={account.id}
        initialCategoryId={crediting ? creditCategory?.id : undefined}
      />
    </>
  )
}

function LatestRow({ row }: { row: TransactionDto }) {
  return (
    <li className="flex min-h-11 items-center gap-3 py-2 text-sm">
      <CategoryAvatar category={row.category} />
      <span className="block min-w-0 flex-1">
        <span className="block truncate font-medium">{displayLabel(row)}</span>
        <span className="text-muted-foreground block truncate text-xs">
          {[formatCalendarDate(row.bookingDate), row.category?.name]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <Amount cents={row.amountCents} transfer={row.kind === 'transfer'} />
    </li>
  )
}
