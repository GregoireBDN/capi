import { Button, EmptyState, Skeleton } from '@capi/ui'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowLeftRightIcon, FileUpIcon } from 'lucide-react'
import type { AccountDto } from '#/api/types.gen'
import { AddPill, SectionTitle, SeePill } from '#/components/shared'
import {
  transactionListQuery,
  RuleOfferBanner,
  TransactionList,
  useTransactionActions,
} from '#/components/transactions'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'

/** Latest transactions shown on the page. */
const LATEST_TRANSACTIONS = 8

/** The latest transactions, as on Opérations, edited in place. */
export function LatestTransactions({
  account,
  writable,
  onImport,
  onAdd,
}: {
  account: AccountDto
  writable: boolean
  onImport: () => void
  onAdd: () => void
}) {
  const categories = useQuery(categoriesQuery)
  const list = useInfiniteQuery(
    transactionListQuery({ accountId: account.id }, 'date_desc'),
  )
  const categoryList = categories.data ?? []
  const actions = useTransactionActions(categoryList)
  const items = (list.data?.pages[0]?.items ?? []).slice(0, LATEST_TRANSACTIONS)
  const total = list.data?.pages[0]?.total ?? 0

  return (
    // No card around the list: its days' cards, as on Opérations.
    <section
      aria-labelledby="account-latest-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle
        id="account-latest-title"
        title="Opérations"
        end={
          total > 0 && (
            <div className="flex shrink-0 items-center gap-2">
              <SeePill
                label="Tout voir"
                to={ROUTES.transactions}
                search={{ account: account.id }}
              />
              {writable && (
                <AddPill
                  iconOnly
                  label="Ajouter une opération"
                  onClick={onAdd}
                />
              )}
            </div>
          )
        }
      />
      <div className="@container">
        {list.isPending ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : list.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-destructive">
              Impossible de charger les opérations.
            </p>
            <Button
              size="sm"
              outline
              variant="secondary"
              onClick={() => void list.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRightIcon />}
            title="Pas encore d’opération"
            actions={
              writable && (
                <Button iconStart={<FileUpIcon />} onClick={onImport}>
                  Importer un relevé
                </Button>
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {actions.offer && (
              <RuleOfferBanner
                offer={actions.offer}
                onDismiss={() => actions.setOffer(null)}
              />
            )}
            {/* By day, as on Opérations (the owner, 2026-12-18). */}
            <TransactionList
              items={items}
              groupByDate
              // « Samedi 28 nov. » when they span months, never two « 28 ».
              manyMonths={
                new Set(items.map((item) => item.bookingDate.slice(0, 7)))
                  .size > 1
              }
              showAccount={false}
              actionsFor={(item) => ({
                onChange: (changes) => void actions.update(item, changes),
                onUpdateManual: (changes) =>
                  actions.updateManual(item, changes),
                onSave: (edit) => actions.saveEdit(item, edit),
              })}
              remaining={0}
              hasMore={false}
              loadingMore={false}
              onLoadMore={() => undefined}
            />
          </div>
        )}
      </div>
    </section>
  )
}
