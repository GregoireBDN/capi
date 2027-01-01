import { cryptoAccountLine } from '@capi/shared/crypto-add-account'
import { formatWholeEuros } from '@capi/shared/money'
import { AnswerFigure, IconDisc, ItemRow, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PencilLineIcon, PlusIcon } from 'lucide-react'
import { cryptoPortfolioQuery } from '../queries'
import { AddPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'

/**
 * One is added, then another (#1954; the owner, 2027-01-01): the total,
 * each place that is there, and « Ajouter autre chose » at the end of them,
 * as many times as one has some.
 */
export function EndStep({
  doneLabel,
  onMore,
  onDone,
}: {
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel: string
  onMore: () => void
  onDone: () => void
}) {
  const inPanel = useInPanel()
  const { data } = useQuery(cryptoPortfolioQuery)
  // No price yet: no « 0 € », which would read as worth nothing.
  const total = data?.totals.valueCents ?? 0
  return (
    <AddPage
      title={inPanel || (data && total === 0) ? 'C’est ajouté' : ''}
      next={{ label: doneLabel, onSelect: onDone }}
    >
      {total > 0 && (
        <AnswerFigure label="Tes cryptos" value={formatWholeEuros(total)} />
      )}
      {data ? (
        <ul
          aria-label="Tes cryptos"
          className="welcome-card card-surface rounded-card p-2"
        >
          {data.accounts.map((account) => {
            const { place, words, amount } = cryptoAccountLine(account)
            return (
              <li key={account.accountId}>
                <ItemRow
                  leading={
                    place ? (
                      <PlaceMark place={place} />
                    ) : (
                      <IconDisc size="lg" tone="tint" color="var(--primary)">
                        <PencilLineIcon />
                      </IconDisc>
                    )
                  }
                  title={account.name}
                  subtitle={words}
                  amount={amount}
                />
              </li>
            )
          })}
          <li>
            <ItemRow
              leading={
                <IconDisc size="lg" tone="tint" color="var(--primary)">
                  <PlusIcon />
                </IconDisc>
              }
              wrapTitle
              title="Ajouter autre chose"
              onClick={onMore}
            />
          </li>
        </ul>
      ) : (
        <Skeleton className="h-64 w-full" aria-label="Chargement" />
      )}
    </AddPage>
  )
}
