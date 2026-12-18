import {
  cn,
  formatSignedPercent,
  ItemList,
  ItemListGroup,
  ItemListRow,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { LandmarkIcon, TrendingUpIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountType } from '#/api/types.gen'
import {
  ACCOUNT_TYPE_ICONS,
  ACCOUNT_TYPE_LABELS,
  EstimatedCents,
} from '#/components/shared'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { accountLinkSearch } from '#/components/account-core'
import type { AccountOrigin } from '#/components/account-core'
import { NewAccountButton } from './AccountEditor'
import { AddInvestmentButton } from './AddInvestmentSheet'
import { todayInParis } from '#/components/dates'
import { useModuleOn } from '#/lib/modules'

export interface AccountListItem {
  id: string
  name: string
  type: AccountType
  institution: string | null
  valueCents: number | null
  /** Date the value is known at; null without any. */
  valueDate: string | null
  /** The value is an estimated month end (#939). */
  valueEstimated?: boolean
  /** Investments: value - contributions, null when contributions are unknown. */
  gainCents?: number | null
  returnRate?: number | null
  /** Investments: the value is older than the account's update rhythm. */
  stale?: boolean
  /**
   * What the row opens: the account page (default), the transactions of
   * the account (cash accounts on the dashboard), or the Crypto page (the
   * crypto accounts' one row on Comptes, #713).
   */
  link?: 'account' | 'transactions' | 'crypto'
}

export interface AccountListGroup {
  id: string
  /** Sentence case; without one the rows stand alone. */
  title?: string
  totalCents?: number
  /** Types the title already names: their rows don't repeat the type. */
  impliedTypes?: AccountType[]
  accounts: AccountListItem[]
}

/** The add buttons under the list, and which of them is the usual action. */
export type AccountListPrimaryAction = 'investment' | 'account'

/** Words that, in an account's name, already say its type. */
const TYPE_WORDS: Record<AccountType, string[]> = {
  checking: ['compte courant', 'courant', 'compte cheques', 'compte joint'],
  savings: ['livret', 'ldds', 'lep', 'pel', 'cel', 'epargne'],
  brokerage: ['pea'],
  securities: ['cto', 'compte titres', 'compte-titres', 'bourse'],
  life_insurance: ['assurance vie', 'assurance-vie', 'per'],
  employee_savings: ['pee', 'perco', 'pereco', 'epargne salariale'],
  crypto: ['crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'wallet'],
  meal_voucher: [
    'titres-restaurant',
    'titres restaurant',
    'titre-restaurant',
    'titre restaurant',
    'tickets restaurant',
    'ticket restaurant',
    'ticket resto',
    'carte resto',
  ],
  gift_card: ['carte cadeau', 'cheque cadeau', 'bon d achat', 'bon cadeau'],
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** True when the account's name already says its type (« Livret A »). */
function nameSaysType(name: string, type: AccountType): boolean {
  const words = ` ${normalize(name).replace(/[^a-z0-9-]+/g, ' ')} `
  return TYPE_WORDS[type].some((word) => words.includes(` ${word} `))
}

const shortDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const longDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `au 31 oct.` this year (Europe/Paris), `au 31 oct. 2025` before. */
function valueDateText(date: string, today = todayInParis()): string {
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  const format = date.slice(0, 4) === today.slice(0, 4) ? shortDate : longDate
  return `au ${format.format(utc)}`
}

function signedCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatCents(cents)}`
}

/** Right, second line: what to do (stale), else the gain, else nothing. */
function rowDetail(account: AccountListItem): ReactNode {
  if (account.stale) {
    return (
      <span className="text-warning-foreground dark:text-warning inline-flex items-center gap-1 font-medium">
        <span aria-hidden className="bg-warning size-1.5 rounded-full" />à
        mettre à jour
      </span>
    )
  }
  if (account.gainCents == null) return null
  return (
    <span
      className={cn(
        account.gainCents > 0 && 'text-chart-delta-good',
        account.gainCents < 0 && 'text-chart-delta-bad',
        account.gainCents === 0 && 'text-muted-foreground',
      )}
    >
      {signedCents(account.gainCents)}
      {account.returnRate != null &&
        ` · ${formatSignedPercent(account.returnRate)}`}
    </span>
  )
}

/**
 * After the value on a phone (#344, « D. Nom puis chiffres »): the value's
 * date in the warning colour when it is to update (« 30 sept. »), else the
 * rate in the gain's colour, else the gain, else nothing. The gain in euros
 * and « institution · date » are on wider rows and the account page.
 */
function compactDetail(account: AccountListItem): ReactNode {
  if (account.stale) {
    return (
      <span className="text-warning-foreground dark:text-warning inline-flex items-center gap-1 font-medium">
        <span aria-hidden className="bg-warning size-1.5 rounded-full" />
        <span className="sr-only">À mettre à jour, valeur </span>
        {account.valueDate === null
          ? 'à mettre à jour'
          : valueDateText(account.valueDate).replace(/^au /, '')}
      </span>
    )
  }
  if (account.gainCents == null) return null
  return (
    <span
      className={cn(
        account.gainCents > 0 && 'text-chart-delta-good',
        account.gainCents < 0 && 'text-chart-delta-bad',
        account.gainCents === 0 && 'text-muted-foreground',
      )}
    >
      {account.returnRate != null
        ? formatSignedPercent(account.returnRate)
        : signedCents(account.gainCents)}
    </span>
  )
}

/** A row as a card: white, round, a little more air. */
const ROW_CARD =
  'card-surface rounded-2xl py-2.5 hover:bg-card focus-visible:bg-card @min-[464px]/item-row:px-3'

/**
 * One account: its type badge, name, institution · value date, value, and
 * on the right the gain over contributions or « à mettre à jour ». On a
 * narrow row (a phone) two lines: the name, then the value and its rate or
 * the stale value's date (#344, « D. Nom puis chiffres »). The whole row is
 * the link; no other control sits on it.
 */
function AccountListRow({
  account,
  impliedTypes = [],
  from,
  card = false,
}: {
  account: AccountListItem
  impliedTypes?: AccountType[]
  /** The page the list is on: the account page's way back (#324). */
  from: AccountOrigin
  /** A white card of its own (E, Patrimoine, the owner 2026-12-18). */
  card?: boolean
}) {
  const { icon: Icon, className: iconClassName } =
    ACCOUNT_TYPE_ICONS[account.type]
  const showType =
    !impliedTypes.includes(account.type) &&
    !nameSaysType(account.name, account.type)
  const parts = [
    showType ? ACCOUNT_TYPE_LABELS[account.type] : null,
    account.institution,
    account.valueDate === null
      ? 'aucune valeur'
      : account.valueEstimated
        ? `estimé ${valueDateText(account.valueDate)}`
        : valueDateText(account.valueDate),
  ].filter((part): part is string => Boolean(part))
  // One string: the row cuts it with … at its end when it doesn't fit.
  const subtitle = parts.join(' · ')
  const row = {
    icon: <Icon />,
    iconClassName,
    title: account.name,
    subtitle,
    value:
      account.valueCents === null ? (
        '—'
      ) : (
        <EstimatedCents
          cents={account.valueCents}
          estimated={account.valueEstimated === true}
        />
      ),
    detail: rowDetail(account),
    compactDetail: compactDetail(account),
  }
  return (
    // Phones: the name, then the value and its rate (#344).
    <ItemListRow
      asChild
      compactWhenNarrow
      className={card ? ROW_CARD : undefined}
      {...row}
    >
      {account.link === 'crypto' ? (
        <Link to={ROUTES.crypto} title="Voir les cryptos" />
      ) : account.link === 'transactions' ? (
        <Link
          to={ROUTES.transactions}
          search={{ account: account.id }}
          title="Voir les opérations"
        />
      ) : (
        <Link
          to={ROUTES.account}
          params={{ accountId: account.id }}
          search={accountLinkSearch(from)}
          title="Voir le détail du compte"
        />
      )}
    </ItemListRow>
  )
}

/**
 * The account list of Épargne, the dashboard and Comptes: groups with their
 * total, rows without rules or per-row buttons, and optionally the two add
 * buttons, stacked at full width, `primaryAction` the solid one; inside the
 * shell they are items of the page's « ⋮ » instead (#386).
 */
export function AccountList({
  groups,
  from,
  primaryAction,
  cards = false,
}: {
  /** Each account a card of its own, on the page (E). */
  cards?: boolean
  groups: AccountListGroup[]
  /** The page the list is on: the account pages' way back (#324). */
  from: AccountOrigin
  /** Shows the add buttons, this one primary; omit for none. */
  primaryAction?: AccountListPrimaryAction
}) {
  // « Ajouter un placement » only with Placements on (#983).
  const investment = useModuleOn('investments') && (
    <AddInvestmentButton
      key="investment"
      icon={<TrendingUpIcon />}
      outline={primaryAction !== 'investment'}
      className="w-full"
      inPageMenu
    />
  )
  const account = (
    <NewAccountButton
      key="account"
      label="Ajouter un compte"
      icon={<LandmarkIcon />}
      outline={primaryAction !== 'account'}
      className="w-full"
      from={from}
      inPageMenu
    />
  )
  return (
    <ItemList>
      {groups
        .filter((group) => group.accounts.length > 0)
        .map((group) => (
          <ItemListGroup
            key={group.id}
            className={cards ? 'space-y-2' : undefined}
            title={group.title}
            total={
              group.totalCents === undefined
                ? undefined
                : formatCents(group.totalCents)
            }
          >
            {group.accounts.map((item) => (
              <AccountListRow
                key={item.id}
                account={item}
                impliedTypes={group.impliedTypes}
                from={from}
                card={cards}
              />
            ))}
          </ItemListGroup>
        ))}
      {primaryAction && (
        // In the page's « ⋮ » inside the shell (#386): the row is then empty.
        <div className="grid gap-2 empty:hidden">
          {primaryAction === 'investment'
            ? [investment, account]
            : [account, investment]}
        </div>
      )}
    </ItemList>
  )
}

/**
 * A list card's figures: the total as the main figure and, when known, the
 * unrealised gain beside it (not in a sentence), then what was paid in
 * (Épargne, #344 follow-up: the investments recap's tiles folded in here).
 */
export function AccountListTotal({
  totalCents,
  gainCents = null,
  paidInCents = null,
}: {
  totalCents: number
  gainCents?: number | null
  /** Contributions to the investments the gain is computed over. */
  paidInCents?: number | null
}) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span className="text-2xl font-semibold whitespace-nowrap tabular-nums">
        {formatCents(totalCents)}
      </span>
      {(gainCents !== null || paidInCents !== null) && (
        <span className="flex flex-wrap items-baseline gap-x-3 text-sm">
          {gainCents !== null && (
            <span
              className={cn(
                'whitespace-nowrap tabular-nums',
                gainCents > 0 && 'text-chart-delta-good',
                gainCents < 0 && 'text-chart-delta-bad',
                gainCents === 0 && 'text-muted-foreground',
              )}
            >
              résultat {signedCents(gainCents)}
            </span>
          )}
          {paidInCents !== null && (
            <span className="text-muted-foreground whitespace-nowrap tabular-nums">
              investi {formatCents(paidInCents)}
            </span>
          )}
        </span>
      )}
    </p>
  )
}
