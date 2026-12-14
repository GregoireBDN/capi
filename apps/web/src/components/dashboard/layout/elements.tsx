import { AnswerFigure, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import { CategoryAvatar, categoryIconComponent } from '#/components/categories'
import { envelopeColor, useEnvelopes } from '#/components/envelopes'
import type {
  AccountType,
  DashboardOverviewDto,
  DashboardWidgetDto,
  EnvelopeSummaryDto,
} from '#/api/types.gen'
import { investmentsSummaryQuery } from '#/components/account-core'
import { recurringListQuery } from '#/components/subscriptions'
import { AccountTypeBadge } from '#/components/transactions'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import {
  ElementCard,
  ElementRow,
  ElementTitle,
  Loading,
  NoAccountLeft,
  pickAccounts,
  Quiet,
  StaleClock,
} from './element-card'

export { ElementCard, NoAccountLeft, pickAccounts, Quiet } from './element-card'
export { NetWorthElement } from './net-worth-element'
export { OwedElement } from './owed-element'

/**
 * The dashboard's elements added by #495, each answering one question in
 * one card, few words, its figures from the endpoint its page uses (and
 * that page's rules), the card's title opening the page.
 */

/**
 * « Soldes »: in sections (Liquidités, Placements, Crypto), one line per
 * account, its name and its balance, a small clock
 * before an old one (owner, 2026-12-14: no « Pas d’enveloppe » / « libre »
 * line and no « au 31 oct. » under each name, they wrapped and hid the
 * figures; envelopes live on Réserves, the date on the account's page).
 */
export function BalancesElement({
  overview,
  widget,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  onEdit?: () => void
}) {
  const picked = pickAccounts(overview.accounts, widget.accountIds)
  // « Décroissant » / « Croissant »: by balance, an unknown one last.
  const accounts =
    widget.settings.balancesSort === 'desc' ||
    widget.settings.balancesSort === 'asc'
      ? sortByBalance(picked, widget.settings.balancesSort)
      : picked
  return (
    <ElementCard title="Soldes" to={ROUTES.accounts}>
      {accounts.length === 0 ? (
        <NoAccountLeft onEdit={onEdit} />
      ) : (
        // In sections, a small muted name over each (owner, 2026-12-14,
        // « 1 ligne avec des sections »), no line between them.
        <div className="space-y-2">
          {balanceSections(accounts).map((section) => (
            <section key={section.id} aria-label={section.title}>
              <h3 className="text-muted-foreground px-2 pt-1 text-xs font-medium">
                {section.title}
              </h3>
              {/* One line each on every width: accounts are read line by
                  line, never as tiles side by side (owner, #540). */}
              <ul>
                {section.accounts.map((account) => (
                  <li key={account.id}>
                    <Link
                      to={ROUTES.account}
                      params={{ accountId: account.id }}
                      className="hover:bg-muted/60 focus-visible:ring-ring flex min-h-11 items-center gap-x-3 rounded-lg px-2 py-1 text-sm outline-none focus-visible:ring-2"
                    >
                      <AccountTypeBadge type={account.type} />
                      <span className="line-clamp-2 min-w-0 flex-1 leading-tight font-medium break-normal">
                        {account.name}
                      </span>
                      {account.stale && account.dataUntil && <StaleClock />}
                      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                        {account.balanceCents === null
                          ? '—'
                          : formatWholeEuros(account.balanceCents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ElementCard>
  )
}

const BALANCE_SECTIONS: readonly {
  id: string
  title: string
  types: readonly AccountType[]
}[] = [
  {
    id: 'cash',
    title: 'Liquidités',
    types: ['checking', 'savings', 'meal_voucher', 'gift_card'],
  },
  {
    id: 'investments',
    title: 'Placements',
    types: ['brokerage', 'securities', 'life_insurance', 'employee_savings'],
  },
  { id: 'crypto', title: 'Crypto', types: ['crypto'] },
]

/** « Soldes »' sections, in their order, an empty one left out. */
export function balanceSections<T extends { type: AccountType }>(
  accounts: T[],
) {
  return BALANCE_SECTIONS.map((section) => ({
    ...section,
    accounts: accounts.filter((account) =>
      section.types.includes(account.type),
    ),
  })).filter((section) => section.accounts.length > 0)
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
  // Nothing planned: the section is not drawn at all (owner, 2026-12-14).
  if (debits.length === 0) return null
  return (
    <ElementCard title={title} to={ROUTES.subscriptions}>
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
    </ElementCard>
  )
}

/* ---------------------------------------------------------------------------
 * Enveloppes
 * ------------------------------------------------------------------------- */

const ENVELOPE_ROWS = 6

/**
 * « Enveloppes » (#429): no card around them (owner, 2026-12-14,
 * « B · Rangées vives »): one row each, a card of its own filled from the
 * left in a franker tint of its colour as far as its share of its target
 * (no fill without a target), its icon on a white disc, its name on one line
 * and what it holds; the row opens the envelope. Money set aside, never a
 * balance.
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
  if (envelopes.length === 0) {
    return (
      <ElementCard title="Enveloppes" to={ROUTES.reserves}>
        <Quiet>Aucune enveloppe</Quiet>
      </ElementCard>
    )
  }
  return (
    <section className="min-w-0 space-y-1.5">
      <ElementTitle title="Enveloppes" to={ROUTES.reserves} />
      <ul className="space-y-2" aria-label="Enveloppes">
        {envelopes.slice(0, ENVELOPE_ROWS).map((envelope) => (
          <EnvelopeRow key={envelope.id} envelope={envelope} />
        ))}
      </ul>
    </section>
  )
}

function EnvelopeRow({ envelope }: { envelope: EnvelopeSummaryDto }) {
  const color = envelopeColor(envelope)
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  const ratio = envelope.plan.progressRatio
  const share = ratio === null ? null : Math.round(Math.min(ratio, 1) * 100)
  return (
    <li className="min-w-0">
      <Link
        to={ROUTES.envelope}
        params={{ envelopeId: envelope.id }}
        className="glass-card focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2 overflow-hidden rounded-2xl py-3 pr-3 pl-2 text-sm outline-none focus-visible:ring-[3px]"
      >
        {share !== null && (
          <span
            role="meter"
            aria-label={envelope.name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={share}
            aria-valuetext={`${share} %`}
            className="vivid-fill absolute inset-y-0 left-0 block rounded-2xl"
            style={{
              // At least the icon's width, so a nearly empty one still shows
              // a round end.
              width: `max(${share}%, 2.6rem)`,
              ['--fill' as string]: color,
            }}
          />
        )}
        <span className="bg-card relative grid size-[32px] shrink-0 place-items-center rounded-full">
          <Icon aria-hidden className="size-4" style={{ color }} />
        </span>
        <span className="relative min-w-0 flex-1 truncate font-semibold">
          {envelope.name}
        </span>
        <span className="relative shrink-0 font-bold whitespace-nowrap tabular-nums">
          {envelope.plan.reached && (
            <CheckIcon
              aria-label="Objectif atteint"
              className="mr-1 inline size-4 align-[-0.15em]"
            />
          )}
          {formatWholeEuros(envelope.totalCents)}
        </span>
      </Link>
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
      {/* The total as the card's big figure, as on « Patrimoine », its gain
          beside it (owner, 2026-12-14, « A · Grand chiffre » with the
          gain or loss next to it). */}
      <AnswerFigure
        size="card"
        data-testid="investments-total"
        value={formatWholeEuros(total)}
        className="px-2 pt-1 pb-2"
        aside={
          gain !== null && (
            <span
              data-testid="investments-gain"
              className={cn(
                'text-sm font-semibold whitespace-nowrap tabular-nums',
                gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
              )}
            >
              {formatSignedWholeEuros(gain)}
            </span>
          )
        }
      />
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
                {account.stale && <StaleClock />}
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
