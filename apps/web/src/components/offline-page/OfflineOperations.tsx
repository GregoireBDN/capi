import { EmptyState, ItemRow } from '@capi/ui'
import { ArrowLeftRightIcon, ArrowRightLeftIcon } from 'lucide-react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { CategoryAvatar } from '#/components/categories'
import { PendingEntries } from '#/components/offline'
import { groupByDay } from '@capi/shared/transaction-changes'
import { Amount, DayHeading } from '#/components/transactions'
import { formatListDay, formatMonth } from '@capi/shared/calendar'
import type { KeptFigures, KeptOperation } from '#/lib/offline/figures'
import { KeptSince } from './KeptSince'

/** « Opérations » without a connection: what waits, then the month's, read only. */
export function OfflineOperations({
  userId,
  figures,
}: {
  userId: string
  figures: KeptFigures | undefined
}) {
  const operations = figures?.operations ?? []
  return (
    <div className="space-y-5">
      <PageHeader
        title="Opérations"
        leading={<PageTile icon={<ArrowLeftRightIcon />} />}
        description={
          figures && (
            <span className="text-sm">
              <span className="text-primary inline-block font-semibold first-letter:uppercase">
                {formatMonth(figures.month)}
              </span>{' '}
              <KeptSince at={figures.at} />
            </span>
          )
        }
      />
      <PendingEntries userId={userId} />
      {operations.length === 0 ? (
        <EmptyState
          icon={<ArrowRightLeftIcon />}
          title="Aucune opération ce mois"
        />
      ) : (
        <div className="space-y-4">
          {groupByDay(operations).map((group) => {
            const heading = formatListDay(group.date, false)
            return (
              <section key={group.date} aria-label={heading}>
                <DayHeading group={group} heading={heading} />
                <ul className="card-surface rounded-card px-1 py-1">
                  {group.items.map((item) => (
                    <OperationLine key={item.id} item={item} />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function OperationLine({ item }: { item: KeptOperation }) {
  const category = item.split ? 'Répartie' : item.category?.name
  return (
    <li>
      <ItemRow
        leading={
          <CategoryAvatar category={item.split ? 'split' : item.category} />
        }
        title={item.label}
        subtitle={category ?? 'Sans catégorie'}
        amount={
          <Amount
            cents={item.amountCents}
            transfer={item.kind === 'transfer'}
            icon={false}
          />
        }
        chevron="none"
      />
    </li>
  )
}
