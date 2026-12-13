import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon, ClockIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CategoryAvatar, categoryIconComponent } from '#/components/categories'
import { envelopeColor, useEnvelopes } from '#/components/envelopes'
import type {
  DashboardAccountDto,
  DashboardOverviewDto,
  DashboardWidgetDto,
  EnvelopeSummaryDto,
} from '#/api/types.gen'
import { investmentsSummaryQuery } from '#/components/account-core'
import { recurringListQuery } from '#/components/subscriptions'
import { AccountTypeBadge } from '#/components/transactions'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { ROUTES } from '#/lib/routes'
import {
  ElementCard,
  ElementRow,
  Loading,
  NoAccountLeft,
  pickAccounts,
  Quiet,
} from './element-card'

export { ElementCard, NoAccountLeft, pickAccounts, Quiet } from './element-card'
export { NetWorthElement } from './net-worth-element'
export { OwedElement } from './owed-element'

/**
 * The dashboard's elements added by #495, each answering one question in
 * one card, few words, its figures from the endpoint its page uses (and
 * that page's rules), the card's title opening the page.
 */

function envelopeAmounts(envelopes: EnvelopeSummaryDto[] | undefined) {
  const amounts = new Map<string, number>()
  for (const envelope of envelopes ?? []) {
    if (envelope.archived) continue
    for (const part of envelope.accounts) {
      amounts.set(
        part.accountId,
        (amounts.get(part.accountId) ?? 0) + part.amountCents,
      )
    }
  }
  return amounts
}

/**
 * « Soldes »: one row per account, its balance, « libre » under it when it
 * holds envelopes (balance − envelopes, never changing the balance), the
 * day its data goes to when it is stale.
 */
export function BalancesElement({
  overview,
  widget,
  year,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  year: string
  onEdit?: () => void
}) {
  const envelopes = useEnvelopes()
  const held = envelopeAmounts(envelopes.data)
  const picked = pickAccounts(overview.accounts, widget.accountIds)
  // « Décroissant » / « Croissant »: by balance, an unknown one last.
  const accounts =
    widget.settings.balancesSort === 'desc' ||
    widget.settings.balancesSort === 'asc'
      ? sortByBalance(picked, widget.settings.balancesSort)
      : picked
  return (
    <ElementCard title="Soldes" to={ROUTES.accounts} className="@container">
      {accounts.length === 0 ? (
        <NoAccountLeft onEdit={onEdit} />
      ) : (
        // A row each on a phone; once the card is wide (« large » on a
        // computer), a tile each, side by side (#495).
        <ul className="grid grid-cols-1 @lg:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] @lg:gap-2 @lg:pt-1">
          {accounts.map((account) => (
            <li key={account.id}>
              <Link
                to={ROUTES.account}
                params={{ accountId: account.id }}
                className="hover:bg-muted/60 focus-visible:ring-ring @lg:bg-muted/40 @lg:hover:bg-muted/70 flex min-h-11 flex-wrap items-center gap-x-3 rounded-lg px-2 py-1 text-sm outline-none focus-visible:ring-2 @lg:h-full @lg:content-start @lg:items-start @lg:gap-y-2 @lg:rounded-xl @lg:p-3"
              >
                <AccountTypeBadge type={account.type} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {account.name}
                  </span>
                  {balanceDetail(account, held.get(account.id), year) && (
                    <span className="text-muted-foreground block text-xs">
                      {balanceDetail(account, held.get(account.id), year)}
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums @lg:basis-full @lg:text-lg">
                  {account.balanceCents === null
                    ? '—'
                    : formatWholeEuros(account.balanceCents)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ElementCard>
  )
}

/** By balance, largest or smallest first; an unknown balance last. */
function sortByBalance<T extends { balanceCents: number | null }>(
  accounts: T[],
  direction: 'desc' | 'asc',
): T[] {
  const sign = direction === 'desc' ? -1 : 1
  return [...accounts].sort((a, b) => {
    if (a.balanceCents === null) return b.balanceCents === null ? 0 : 1
    if (b.balanceCents === null) return -1
    return sign * (a.balanceCents - b.balanceCents)
  })
}

function balanceDetail(
  account: DashboardAccountDto,
  inEnvelopes: number | undefined,
  year: string,
): ReactNode {
  const parts: ReactNode[] = []
  // Always a line, so every account reads the same (#495).
  if (inEnvelopes && account.balanceCents !== null) {
    parts.push(`${formatWholeEuros(account.balanceCents - inEnvelopes)} libre`)
  } else {
    parts.push('Pas d’enveloppe')
  }
  if (account.stale && account.dataUntil) {
    parts.push(
      <span
        key="stale"
        className="text-warning-foreground dark:text-warning font-medium"
      >
        au {formatShortDay(account.dataUntil, year)}
      </span>,
    )
  }
  if (parts.length === 0) return undefined
  return parts.flatMap((part, index) => (index === 0 ? [part] : [' · ', part]))
}

/* ---------------------------------------------------------------------------
 * Patrimoine, Fin de mois on their own
 * ------------------------------------------------------------------------- */

/** The periods the curve can cover, in years (#495, on the card itself). */
const UPCOMING_ROWS = 5

/** `2026-11-26` + 7 → `2026-12-03`, calendar days. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date + days))
    .toISOString()
    .slice(0, 10)
}

const weekdayDay = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

/**
 * When a debit falls, in a few letters: « Aujourd’hui », « Demain », else
 * the short weekday and the day (« Sam. 28 », « Mar. 1er »).
 */
export function debitDay(date: string, today: string): string {
  if (date === today) return 'Aujourd’hui'
  if (date === addDays(today, 1)) return 'Demain'
  const label = weekdayDay
    .format(new Date(`${date}T00:00:00Z`))
    .replace(/ 1$/, ' 1er')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * « Prélèvements » (#495, the owner's « A. Total en tête »): what the
 * confirmed debits expected in the next 7 or 30 days (subscriptions, fixed
 * costs, prepaid renewals) add up to, in large, then each one with its
 * category's icon and its day, soonest first. A debit is always money out:
 * no minus sign.
 */
export function UpcomingElement({
  widget,
  today,
  onEdit,
}: {
  widget: DashboardWidgetDto
  today: string
  onEdit?: () => void
}) {
  const { data } = useQuery(recurringListQuery)
  const days = widget.settings.upcomingDays ?? 7
  const until = addDays(today, days)
  const chosen = widget.accountIds === null ? null : new Set(widget.accountIds)
  const title = `Prélèvements · ${days} j`
  if (chosen?.size === 0) {
    return (
      <ElementCard title={title} to={ROUTES.subscriptions}>
        <NoAccountLeft onEdit={onEdit} />
      </ElementCard>
    )
  }
  if (!data) {
    return (
      <ElementCard title={title} to={ROUTES.subscriptions}>
        <Loading />
      </ElementCard>
    )
  }
  const debits = data
    .filter(
      (item) =>
        item.status === 'confirmed' &&
        item.direction === 'debit' &&
        !item.ended &&
        item.nextExpectedDate !== null &&
        item.nextExpectedDate >= today &&
        item.nextExpectedDate <= until &&
        (chosen === null || chosen.has(item.accountId)),
    )
    .sort((a, b) => a.nextExpectedDate!.localeCompare(b.nextExpectedDate!))
  const total = debits.reduce(
    (sum, item) => sum + Math.abs(item.typicalAmountCents),
    0,
  )
  return (
    <ElementCard title={title} to={ROUTES.subscriptions}>
      {debits.length === 0 ? (
        <Quiet>
          <CheckIcon aria-hidden className="size-4" />
          Rien de prévu
        </Quiet>
      ) : (
        <>
          <p
            data-testid="upcoming-total"
            className="px-2 pb-2 text-[2rem] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums"
          >
            {formatWholeEuros(total)}
          </p>
          <ul className="space-y-0.5">
            {debits.slice(0, UPCOMING_ROWS).map((item) => (
              <ElementRow
                key={item.id}
                badge={
                  <CategoryAvatar
                    category={
                      item.categoryId === null
                        ? null
                        : { color: item.categoryColor, icon: item.categoryIcon }
                    }
                    className="size-[34px]"
                  />
                }
                title={item.name}
                detail={debitDay(item.nextExpectedDate!, today)}
                value={formatWholeEuros(Math.abs(item.typicalAmountCents))}
                link={{ to: ROUTES.subscriptions }}
              />
            ))}
          </ul>
          {debits.length > UPCOMING_ROWS && (
            <p className="text-muted-foreground px-2 pt-1 text-xs">
              {debits.length - UPCOMING_ROWS === 1
                ? '1 autre'
                : `${debits.length - UPCOMING_ROWS} autres`}
            </p>
          )}
        </>
      )}
    </ElementCard>
  )
}

/* ---------------------------------------------------------------------------
 * Enveloppes
 * ------------------------------------------------------------------------- */

const ENVELOPE_JARS = 6

/**
 * « Enveloppes » (#429; #495, the owner's « C. Bocaux »): one jar each,
 * three a row, filled to the share of its target in its colour, its icon at
 * the top and that share at the bottom (no fill and no share without a
 * target); under it its name, readable on two lines, then what it holds.
 * Money set aside, never a balance.
 */
export function EnvelopesElement({ widget }: { widget: DashboardWidgetDto }) {
  const { data } = useEnvelopes()
  if (!data) {
    return (
      <ElementCard title="Enveloppes" to={ROUTES.reserves}>
        <Loading />
      </ElementCard>
    )
  }
  const chosen =
    widget.envelopeIds === null ? null : new Set(widget.envelopeIds)
  const envelopes = data.filter(
    (envelope) =>
      !envelope.archived && (chosen === null || chosen.has(envelope.id)),
  )
  return (
    <ElementCard title="Enveloppes" to={ROUTES.reserves}>
      {envelopes.length === 0 ? (
        <Quiet>Aucune enveloppe</Quiet>
      ) : (
        <ul className="grid grid-cols-3 gap-x-3 gap-y-4 px-2 pt-1 pb-2">
          {envelopes.slice(0, ENVELOPE_JARS).map((envelope) => (
            <EnvelopeJar key={envelope.id} envelope={envelope} />
          ))}
        </ul>
      )}
    </ElementCard>
  )
}

function EnvelopeJar({ envelope }: { envelope: EnvelopeSummaryDto }) {
  const color = envelopeColor(envelope)
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  const ratio = envelope.plan.progressRatio
  const share = ratio === null ? null : Math.round(Math.min(ratio, 1) * 100)
  return (
    <li className="flex min-w-0 flex-col items-center gap-1 text-center">
      <span
        role={share === null ? undefined : 'meter'}
        aria-label={share === null ? undefined : envelope.name}
        aria-valuemin={share === null ? undefined : 0}
        aria-valuemax={share === null ? undefined : 100}
        aria-valuenow={share ?? undefined}
        aria-valuetext={share === null ? undefined : `${share} %`}
        className="relative block h-[84px] w-full overflow-hidden rounded-2xl"
        style={{
          backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`,
        }}
      >
        {share !== null && (
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0"
            style={{
              // A sliver even near 0 %, so the jar reads as one.
              height: `${Math.max(share, 6)}%`,
              backgroundColor: `color-mix(in srgb, ${color} 55%, transparent)`,
            }}
          />
        )}
        <Icon
          aria-hidden
          className="absolute top-2 left-1/2 size-5 -translate-x-1/2"
          style={{ color }}
        />
        {share !== null && (
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-1.5 text-xs font-bold tabular-nums"
          >
            {envelope.plan.reached ? (
              <CheckIcon className="mx-auto size-4" />
            ) : (
              `${share} %`
            )}
          </span>
        )}
      </span>
      <span className="line-clamp-2 min-h-[2.5em] text-xs leading-tight font-semibold break-normal">
        {envelope.name}
      </span>
      <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
        {formatWholeEuros(envelope.totalCents)}
      </span>
    </li>
  )
}

/* ---------------------------------------------------------------------------
 * Placements
 * ------------------------------------------------------------------------- */

/**
 * « Placements »: the value of the investment accounts, their gain over what
 * was invested (the investment summary's rules), one row each.
 */
export function InvestmentsElement({
  widget,
  onEdit,
}: {
  widget: DashboardWidgetDto
  onEdit?: () => void
}) {
  const { data } = useQuery(investmentsSummaryQuery)
  if (!data) {
    return (
      <ElementCard title="Placements" to={ROUTES.accounts}>
        <Loading />
      </ElementCard>
    )
  }
  const accounts = pickAccounts(data.accounts, widget.accountIds)
  if (accounts.length === 0) {
    return (
      <ElementCard title="Placements" to={ROUTES.accounts}>
        {widget.accountIds === null ? (
          <Quiet>Aucun placement</Quiet>
        ) : (
          <NoAccountLeft onEdit={onEdit} />
        )}
      </ElementCard>
    )
  }
  const total = accounts.reduce(
    (sum, account) => sum + (account.valueCents ?? 0),
    0,
  )
  const gains = accounts.filter((account) => account.gainCents !== null)
  const gain =
    gains.length > 0
      ? gains.reduce((sum, account) => sum + account.gainCents!, 0)
      : null
  return (
    <ElementCard title="Placements" to={ROUTES.accounts}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 px-2 pb-1">
        <span className="text-[1.45rem] font-semibold tracking-tight whitespace-nowrap tabular-nums">
          {formatWholeEuros(total)}
        </span>
        {gain !== null && (
          <span
            className={cn(
              'text-sm font-medium whitespace-nowrap tabular-nums',
              gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
            )}
          >
            {formatSignedWholeEuros(gain)}
          </span>
        )}
      </p>
      <ul>
        {accounts.map((account) => (
          <ElementRow
            key={account.id}
            badge={<AccountTypeBadge type={account.type} />}
            title={account.name}
            value={
              // An old value: a small clock before it, no words (the
              // owner's « P1 · Petite horloge », 2026-12-11).
              <span className="inline-flex items-center gap-1.5">
                {account.stale && (
                  <span
                    role="img"
                    aria-label="Valeur ancienne"
                    className="bg-warning/20 text-warning-foreground dark:text-warning grid size-5 place-items-center rounded-full"
                  >
                    <ClockIcon aria-hidden className="size-3" />
                  </span>
                )}
                {account.valueCents === null
                  ? '—'
                  : formatWholeEuros(account.valueCents)}
              </span>
            }
            link={{ to: ROUTES.account, params: { accountId: account.id } }}
          />
        ))}
      </ul>
    </ElementCard>
  )
}
