import { currentDay } from '@capi/shared/calendar'
import { accountState } from '@capi/shared/statement-year'
import type { AccountState } from '@capi/shared/statement-year'
import { groupByAccount } from '@capi/shared/statements'
import type { AccountImports as Grouped } from '@capi/shared/statements'
import { Button, IconDisc, Skeleton, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'
import type { AccountDto, ImportSummaryDto } from '#/api'
import { balanceHistoryQuery } from '#/components/account-core'
import { LoadError } from '#/components/errors'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { importsQuery } from './api'

export type AccountImports = Grouped<ImportSummaryDto>

/**
 * The accounts of Relevés, a card each (#1650): « À jour » with a tick, or
 * what it lacks in amber with « Ajouter ». The rest (months, balance gaps,
 * imports) is on the account's own page, which the card opens.
 */
export function AccountCards({
  accounts,
  firstId,
  onAdd,
}: {
  /** The bank accounts, one card each (#540). */
  accounts: readonly AccountDto[]
  /** The account the page was opened from: listed first (#1277). */
  firstId?: string
  /** Files picked for this account. */
  onAdd: (accountId: string) => void
}) {
  const history = useQuery(importsQuery)
  if (history.isPending) {
    return (
      <div className="space-y-3" aria-label="Chargement des comptes">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    )
  }
  if (history.isError) {
    return <LoadError error={history.error} onRetry={() => history.refetch()} />
  }
  const today = currentDay()
  return (
    <ul aria-label="Comptes" className="space-y-3">
      {groupByAccount(accounts, history.data, firstId).map((group) => (
        <AccountCard
          key={group.id}
          group={group}
          today={today}
          // An archived account keeps its imports and takes no other.
          onAdd={
            accounts.some(({ id }) => id === group.id)
              ? () => onAdd(group.id)
              : undefined
          }
        />
      ))}
    </ul>
  )
}

/** How many times the account's balances do not follow on. */
function useGapCount(group: AccountImports): number {
  const imported = group.imports.some((item) => item.status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  return imported ? (history.data?.gaps.length ?? 0) : 0
}

function AccountCard({
  group,
  today,
  onAdd,
}: {
  group: AccountImports
  today: string
  onAdd?: () => void
}) {
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[group.type]
  const state = accountState(group, today, useGapCount(group))
  const adds = state.asks && onAdd
  return (
    <li className="card-surface rounded-card flex items-center gap-2 pr-3.5">
      <Link
        to={ROUTES.importAccount}
        params={{ accountId: group.id }}
        className="focus-visible:ring-ring/50 rounded-card flex min-h-[70px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 outline-none focus-visible:ring-[3px]"
      >
        <IconDisc color={color} tone="tint" size="lg">
          <Icon />
        </IconDisc>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold max-[350px]:text-[18px]">
            {group.name}
          </span>
          <span
            className={cn(
              'block text-sm leading-snug',
              state.tone === 'late'
                ? 'text-warning-foreground dark:text-warning'
                : 'text-muted-foreground',
            )}
          >
            {state.words}
          </span>
        </span>
        {!adds && <Mark tone={state.tone} />}
      </Link>
      {adds && (
        <Button
          size="sm"
          variant="secondary"
          className="touch-hitbox bg-primary/10 text-primary hover:bg-primary/15 shrink-0 rounded-full font-semibold"
          aria-label={`Ajouter un relevé à ${group.name}`}
          onClick={onAdd}
        >
          <PlusIcon aria-hidden strokeWidth={2.6} />
          Ajouter
        </Button>
      )}
    </li>
  )
}

/** A tick once up to date; else that the card opens something to look at. */
function Mark({ tone }: Pick<AccountState, 'tone'>) {
  if (tone !== 'good')
    return (
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
    )
  return (
    <span
      aria-hidden
      className="bg-primary text-primary-foreground grid size-[28px] shrink-0 place-items-center rounded-full"
    >
      <CheckIcon className="size-[17px]" strokeWidth={3} />
    </span>
  )
}
