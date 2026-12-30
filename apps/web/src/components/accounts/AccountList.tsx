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
import { accountSubtitle, rowAside, signedCents } from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { ACCOUNT_TYPE_ICONS, EstimatedCents } from '#/components/shared'
import { formatCents } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { accountLinkSearch } from '#/components/account-core'
import type { AccountOrigin } from '#/components/account-core'
import { NewAccountButton } from './AccountEditor'
import { useModuleOn } from '#/lib/modules'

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
 * Under the value on a phone (#1546, the phone app's row): the value's
 * date in the warning colour when it is to update (« 30 sept. »), else the
 * rate in the gain's colour, else the gain, else nothing. The gain in euros
 * and « institution · date » are on wider rows and the account page.
 */
function compactDetail(account: AccountListItem): ReactNode {
  const aside = rowAside(account)
  if (!aside) return null
  if (aside.tone === 'stale') {
    return (
      <span className="text-warning-foreground dark:text-warning inline-flex items-center gap-1 font-medium">
        <span aria-hidden className="bg-warning size-1.5 rounded-full" />
        <span className="sr-only">À mettre à jour, valeur </span>
        {aside.text}
      </span>
    )
  }
  return (
    <span
      className={cn(
        aside.tone === 'good' && 'text-chart-delta-good',
        aside.tone === 'bad' && 'text-chart-delta-bad',
        aside.tone === 'neutral' && 'text-muted-foreground',
      )}
    >
      {aside.text}
    </span>
  )
}

/** A row as a card: white, round, a little more air. */
const ROW_CARD =
  'card-surface rounded-2xl py-2.5 hover:bg-card focus-visible:bg-card @min-[464px]/item-row:px-3'

/**
 * One account: its type badge, name, institution · value date, value, and
 * on the right the gain over contributions or « à mettre à jour ». On a
 * narrow row (a phone) the phone app's row (#1546): the name, and on the
 * right the value over its rate or the stale value's date, no chevron. The
 * whole row is the link; no other control sits on it.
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
  // One string: the row cuts it with … at its end when it doesn't fit.
  const subtitle = accountSubtitle(account, impliedTypes)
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
    // Phones: the name, the value and its rate on the right (#1546).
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
    <NewAccountButton
      key="investment"
      label="Ajouter un placement"
      only="investments"
      icon={<TrendingUpIcon />}
      outline={primaryAction !== 'investment'}
      className="w-full"
      from={from}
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
