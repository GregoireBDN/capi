import { groupByAccount } from '@capi/shared/statements'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, CardContent, Skeleton } from '@capi/ui'
import type { AccountDto } from '#/api'
import { bankConnectionsQuery } from '#/components/bank-connections'
import { SectionTitle } from '#/components/shared'
import { importsQuery } from './api'
import { genericErrorMessage } from './errors'
import { ImportAccountCard, ImportAccountLine } from './ImportAccountRow'

interface ImportHistoryProps {
  /** The bank accounts, one row each (#540). */
  accounts: readonly AccountDto[]
  /** The account the page was opened from: listed first (#1277). */
  firstId?: string
}

/** MOCKUP ONLY: the direction shown, `?v=a|b|c`. */
function variant(): string {
  if (typeof window === 'undefined') return 'a'
  return new URLSearchParams(window.location.search).get('v') ?? 'a'
}

/**
 * The accounts of Relevés, one row each: its state at a glance, the rest
 * (months, balance gaps, imports) on the account's own page.
 */
export function ImportHistory({ accounts, firstId }: ImportHistoryProps) {
  const history = useQuery(importsQuery)
  const banks = useQuery(bankConnectionsQuery)
  const isFed = (id: string) =>
    (banks.data?.connections ?? []).some(({ accounts: opened }) =>
      opened.some(({ accountId }) => accountId === id),
    )

  if (history.isPending) {
    return (
      <div className="space-y-3" aria-label="Chargement de l’historique">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    )
  }
  if (history.isError) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-destructive">
            {genericErrorMessage(history.error)}
          </p>
          <Button
            size="sm"
            variant="secondary"
            outline
            onClick={() => void history.refetch()}
          >
            Réessayer
          </Button>
        </CardContent>
      </Card>
    )
  }

  const today = currentDay()
  const groups = groupByAccount(accounts, history.data, firstId)
  const v = variant()

  return (
    <section aria-label="Imports par compte" className="space-y-2">
      <SectionTitle title="Comptes" />
      {v === 'b' ? (
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.id}>
              <ImportAccountCard
                group={group}
                today={today}
                fed={isFed(group.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="gap-1 px-3 py-2">
          <ul>
            {groups.map((group) => (
              <li key={group.id}>
                <ImportAccountLine
                  group={group}
                  today={today}
                  fed={isFed(group.id)}
                  strip={v === 'c'}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}
