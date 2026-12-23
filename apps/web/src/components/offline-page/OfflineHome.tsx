import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useId } from 'react'
import { EnvelopeRow } from '#/components/dashboard'
import { ErrorScreen } from '#/components/errors'
import { PendingEntries, pendingQuery } from '#/components/offline'
import { SectionTitle } from '#/components/shared'
import { currentMonth, ofMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import type { KeptFigures } from '#/lib/offline/figures'
import { KeptSince } from './KeptSince'

/** « Accueil » without a connection: the balance, what waits, the budgets. */
export function OfflineHome({
  userId,
  figures,
  onAdd,
  onRetry,
}: {
  userId: string
  figures: KeptFigures | undefined
  onAdd: (categoryId?: string) => void
  onRetry: () => void
}) {
  const waiting = useQuery(pendingQuery(userId)).data?.length ?? 0
  const accounts = figures?.accounts ?? []
  const budgets = figures?.budgets ?? []
  if (waiting + accounts.length + budgets.length === 0) {
    return (
      <ErrorScreen
        kind="offline"
        heading="h1"
        action={
          <Button type="button" size="lg" onClick={() => onAdd()}>
            <PlusIcon aria-hidden />
            Ajouter
          </Button>
        }
        secondary={
          <Button type="button" variant="secondary" outline onClick={onRetry}>
            Réessayer
          </Button>
        }
      />
    )
  }
  return (
    <div className="space-y-6">
      <h1 className="sr-only">Accueil, hors ligne</h1>
      {figures && accounts.length > 0 && (
        <Balances accounts={accounts} at={figures.at} />
      )}
      <PendingEntries userId={userId} />
      {figures && budgets.length > 0 && (
        <Budgets
          month={figures.month}
          budgets={budgets}
          // Under a balance, which already says when.
          at={accounts.length === 0 ? figures.at : undefined}
          onAdd={onAdd}
        />
      )}
    </div>
  )
}

/** The first checking account in large, the others a line each under it. */
function Balances({
  accounts,
  at,
}: {
  accounts: KeptFigures['accounts']
  at: number
}) {
  const [first, ...others] = accounts
  return (
    <section aria-label="Soldes" className="space-y-1 px-1 pt-2">
      <h2 className="text-muted-foreground text-[0.75rem] leading-snug">
        {first.name} <KeptSince at={at} />
      </h2>
      <p className="font-figure text-[min(56px,18cqi)] whitespace-nowrap">
        {balance(first.balanceCents)}
      </p>
      {others.map((account) => (
        <p key={account.id} className="flex justify-between gap-3 text-sm">
          <span className="text-muted-foreground min-w-0 truncate">
            {account.name}
          </span>
          <span className="shrink-0 font-semibold tabular-nums">
            {balance(account.balanceCents)}
          </span>
        </p>
      ))}
    </section>
  )
}

function balance(cents: number | null): string {
  return cents === null ? '—' : formatWholeEuros(cents)
}

/** « Budgets suivis » as on the dashboard: a tap adds an expense in it. */
function Budgets({
  month,
  budgets,
  at,
  onAdd,
}: {
  month: string
  at: number | undefined
  budgets: KeptFigures['budgets']
  onAdd: (categoryId: string) => void
}) {
  const titleId = useId()
  const live = month === currentMonth()
  return (
    <section aria-labelledby={titleId} className="space-y-1">
      <SectionTitle
        id={titleId}
        title={live ? 'Budgets suivis' : `Budgets ${ofMonth(month)}`}
        end={at !== undefined && <KeptSince at={at} />}
      />
      <ul className="space-y-2 pt-0.5">
        {budgets.map((item) => (
          <EnvelopeRow
            key={item.categoryId}
            item={item}
            live={live}
            onAdd={() => onAdd(item.categoryId)}
          />
        ))}
      </ul>
    </section>
  )
}
