import { useQuery } from '@tanstack/react-query'
import { ArrowRightLeft, House, Store } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { monthOf } from '@capi/shared/calendar'
import { moduleOfAccountType } from '@capi/shared/modules'
import { formatCents } from '@capi/shared/money'
import { monthlyWords, owedWords } from '@capi/shared/search-everything'
import type { SearchItem } from '@capi/shared/search-everything'
import { formatShortDay } from '@capi/shared/period'
import { searchPages } from '@capi/shared/search-pages'
import { displayLabel } from '@capi/shared/transaction-labels'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { ANSWER_TONE, SECTION_TONES } from '@capi/shared/tones'
import { contactsQuery } from '#/add/queries'
import type {
  AccountDto,
  CategoryDto,
  ContactDto,
  EnvelopeSummaryDto,
  RecurringItemDto,
  TransactionDto,
} from '#/api/types.gen'
import { EnvelopeDisc } from '#/envelopes/AccountEnvelopes'
import { envelopeBadge } from '#/envelopes/badge'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { pageOf } from '#/lib/pages'
import type { IsOn } from '#/lib/pages'
import {
  accountsQuery,
  categoriesQuery,
  envelopesQuery,
  recurringQuery,
  useModules,
} from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { PersonDisc, personColor } from '#/owed/PersonDisc'
import { Mark } from '#/subscriptions/Mark'
import { Disc } from '#/ui/Disc'

export const DISC = 40

/** One row of the search: what is matched, what is drawn, where it leads. */
export interface SearchEntry extends SearchItem {
  mark: ReactNode
  /** Its own: an answer about it has its chart and its bar in it. */
  color: string
  /** A few words or a figure at the row's end. */
  detail?: string
  /** A page's address, or a panel's with its params. */
  href: string | { pathname: string; params: Record<string, string> }
  /** What Opérations lists once there (a category, an operation's words). */
  operations?: TransactionsSearch
}

/** The web's pages the app keeps at another address. */
const ELSEWHERE: Record<string, string> = {
  '/settings/contacts': '/owed/contacts',
}

function pageEntries(isOn: IsOn, theme: Theme): SearchEntry[] {
  return searchPages(isOn).map((page) => {
    const known = pageOf(page.id)
    return {
      ...page,
      mark: (
        <Disc
          icon={known ? PAGE_ICONS[known] : House}
          color={theme[ANSWER_TONE]}
          size={DISC}
        />
      ),
      color: theme[ANSWER_TONE],
      href: ELSEWHERE[page.id] ?? page.id,
    }
  })
}

function accountEntries(
  accounts: readonly AccountDto[],
  isOn: IsOn,
  theme: Theme,
): SearchEntry[] {
  return accounts
    .filter((account) => {
      const module = moduleOfAccountType(account.type)
      return !account.archivedAt && (module === undefined || isOn(module))
    })
    .map((account) => {
      const { icon, tone } = ACCOUNT_ICONS[account.type]
      return {
        kind: 'account',
        id: account.id,
        name: account.name,
        also: account.institution ? [account.institution] : undefined,
        mark: <Disc icon={icon} color={theme[tone]} size={DISC} />,
        color: theme[tone],
        detail:
          account.balanceCents === null
            ? undefined
            : formatCents(account.balanceCents),
        href: `/accounts/${account.id}`,
      }
    })
}

/** The debits the owner follows: subscriptions and fixed costs. */
function subscriptionEntries(
  items: readonly RecurringItemDto[],
  theme: Theme,
): SearchEntry[] {
  return items
    .filter((item) => item.status === 'confirmed' && item.direction === 'debit')
    .map((item) => {
      const tone = SECTION_TONES[item.isSubscription ? 'subscription' : 'fixed']
      return {
        kind: 'subscription',
        id: item.id,
        name: item.name,
        mark: <Mark item={item} color={theme[tone]} size={DISC} />,
        color: theme[tone],
        detail: monthlyWords(item.monthlyEquivalentCents, formatCents),
        href: '/subscriptions',
      }
    })
}

function personEntries(
  contacts: readonly ContactDto[],
  theme: Theme,
): SearchEntry[] {
  return contacts.map((contact) => ({
    kind: 'person',
    id: contact.id,
    name: contact.name,
    mark: <PersonDisc name={contact.name} size={DISC} />,
    color: personColor(contact.name, theme),
    detail: owedWords(contact.owedToMeCents, contact.iOweCents, formatCents),
    href: `/owed/${contact.id}`,
  }))
}

function envelopeEntries(
  envelopes: readonly EnvelopeSummaryDto[],
  theme: Theme,
): SearchEntry[] {
  return envelopes
    .filter((envelope) => !envelope.archived)
    .map((envelope) => ({
      kind: 'envelope',
      id: envelope.id,
      name: envelope.name,
      mark: <EnvelopeDisc envelope={envelope} />,
      color: envelopeBadge(envelope, theme).color,
      href: `/envelopes/${envelope.id}`,
    }))
}

function categoryEntries(
  categories: readonly CategoryDto[],
  theme: Theme,
): SearchEntry[] {
  return categories
    .filter((category) => !category.archivedAt)
    .map((category) => ({
      kind: 'category',
      id: category.id,
      name: category.name,
      mark: (
        <Disc
          icon={categoryIcon(category.icon)}
          color={category.color}
          size={DISC}
        />
      ),
      color: category.color ?? theme.chartOther,
      // Its operations, every month.
      href: '/transactions',
      operations: { category: category.id, month: ALL_MONTHS },
    }))
}

const NONE: readonly never[] = []

/**
 * Everything the search can open but the operations (#1570), the web's own
 * list: pages and settings, accounts, subscriptions and fixed costs, people,
 * envelopes, categories. A module switched off brings nothing: its pages
 * leave the list and its route is never asked (ADR 0013).
 */
export function useSearchEntries(): SearchEntry[] {
  const theme = useTheme()
  const isOn = useModules()
  const accounts = useQuery(accountsQuery)
  const categories = useQuery(categoriesQuery)
  const recurring = useQuery({
    ...recurringQuery,
    enabled: isOn('subscriptions'),
  })
  const contacts = useQuery({
    ...contactsQuery,
    enabled: isOn('shared-expenses'),
  })
  const envelopes = useQuery({ ...envelopesQuery, enabled: isOn('envelopes') })
  return [
    ...pageEntries(isOn, theme),
    ...accountEntries(accounts.data ?? NONE, isOn, theme),
    ...subscriptionEntries(recurring.data ?? NONE, theme),
    ...personEntries(contacts.data ?? NONE, theme),
    ...envelopeEntries(envelopes.data ?? NONE, theme),
    ...categoryEntries(categories.data ?? NONE, theme),
  ]
}

/** An operation's disc, here and, in its colour, in an answer. */
export function OperationMark({ color }: { color?: string }) {
  const theme = useTheme()
  return <Disc icon={ArrowRightLeft} color={color ?? theme.muted} size={DISC} />
}

/** What an answer names: its mark, its colour, where it leads. */
export type NamedThing = Pick<SearchEntry, 'mark' | 'color' | 'operations'> &
  Partial<Pick<SearchEntry, 'href'>>

/** A shop has no page: the operations that say its name. */
export const shopThing = (name: string, color: string): NamedThing => ({
  mark: <Disc icon={Store} color={color} size={DISC} />,
  color,
  href: '/transactions',
  operations: { month: ALL_MONTHS, q: name },
})

/** An operation found by `GET /api/transactions` as a row of the search. */
export function operationEntry(
  transaction: TransactionDto,
): Omit<SearchEntry, 'kind' | 'color'> {
  const name = displayLabel(transaction)
  return {
    id: transaction.id,
    name,
    mark: <OperationMark />,
    detail: `${formatShortDay(transaction.bookingDate)} · ${formatCents(transaction.amountCents)}`,
    // Opérations on its month, with the words that find it.
    href: '/transactions',
    operations: { month: monthOf(transaction.bookingDate), q: name },
  }
}
