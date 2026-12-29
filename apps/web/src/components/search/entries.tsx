import { useQuery } from '@tanstack/react-query'
import { linkOptions } from '@tanstack/react-router'
import type { NavigateOptions } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ArrowRightLeftIcon, StoreIcon } from 'lucide-react'
import { CategoryIcon, IconDisc } from '@capi/ui'
import { monthOf } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import type { ModuleId } from '@capi/shared/modules'
import { formatShortDay } from '@capi/shared/period'
import { searchPages } from '@capi/shared/search-pages'
import { ALL_MONTHS } from '@capi/shared/transaction-search'
import { monthlyWords, owedWords } from '@capi/shared/search-everything'
import type { SearchItem } from '@capi/shared/search-everything'
import { ANSWER_TONE } from '@capi/shared/tones'
import { displayLabel } from '@capi/shared/transaction-labels'
import type {
  AccountDto,
  CategoryDto,
  ContactDto,
  EnvelopeSummaryDto,
  RecurringItemDto,
  TransactionDto,
} from '#/api/types.gen'
import {
  EnvelopeAvatar,
  envelopeColor,
  envelopesQuery,
} from '#/components/envelopes'
import { ContactAvatar, contactColor, contactsQuery } from '#/components/owed'
import { ACCOUNT_TYPE_ICONS, TONE_COLORS } from '#/components/shared'
import {
  SECTIONS,
  SubscriptionMark,
  recurringListQuery,
} from '#/components/subscriptions'
import { useAccountTypeShown, useModuleQuery, useModules } from '#/lib/modules'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { pageIcon } from './page-icons'

/** Where a result leads: a link of the app, its params and its search. */
type Target = NavigateOptions

/** What Capi's answers about everything are in. */
export const PLAIN = TONE_COLORS[ANSWER_TONE]

/** One row of the search: what is matched, what is drawn, where it leads. */
export interface SearchEntry extends SearchItem {
  mark: ReactNode
  /** Its own: an answer about it has its chart and its bar in it. */
  color: string
  /** A few words or a figure at the row's end. */
  detail?: string
  target: Target
}

function pageEntries(isOn: (id: ModuleId) => boolean): SearchEntry[] {
  return searchPages(isOn).map((page) => {
    const Icon = pageIcon(page.id)
    return {
      ...page,
      mark: (
        <IconDisc size="lg" color={PLAIN} tone="tint">
          <Icon />
        </IconDisc>
      ),
      color: PLAIN,
      // The shared list's addresses are the web's (`pages.test.ts`).
      target: { to: page.id } as NavigateOptions,
    }
  })
}

function accountEntries(
  accounts: readonly AccountDto[],
  typeShown: (type: string) => boolean,
): SearchEntry[] {
  return accounts
    .filter((account) => !account.archivedAt && typeShown(account.type))
    .map((account) => {
      const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[account.type]
      return {
        kind: 'account',
        id: account.id,
        name: account.name,
        also: account.institution ? [account.institution] : undefined,
        mark: (
          <IconDisc size="lg" color={color} tone="tint">
            <Icon />
          </IconDisc>
        ),
        color,
        detail:
          account.balanceCents === null
            ? undefined
            : formatCents(account.balanceCents),
        target: linkOptions({
          to: ROUTES.account,
          params: { accountId: account.id },
        }),
      }
    })
}

/** The debits the owner follows: subscriptions and fixed costs. */
function subscriptionEntries(
  items: readonly RecurringItemDto[],
): SearchEntry[] {
  return items
    .filter((item) => item.status === 'confirmed' && item.direction === 'debit')
    .map((item) => {
      const { color } = SECTIONS[item.isSubscription ? 'subscription' : 'fixed']
      return {
        kind: 'subscription',
        id: item.id,
        name: item.name,
        mark: (
          <SubscriptionMark name={item.name} icon={item.icon} color={color} />
        ),
        color,
        detail: monthlyWords(item.monthlyEquivalentCents, formatCents),
        target: linkOptions({ to: ROUTES.subscriptions }),
      }
    })
}

function personEntries(contacts: readonly ContactDto[]): SearchEntry[] {
  return contacts.map((contact) => ({
    kind: 'person',
    id: contact.id,
    name: contact.name,
    mark: <ContactAvatar name={contact.name} />,
    color: contactColor(contact.name),
    detail: owedWords(contact.owedToMeCents, contact.iOweCents, formatCents),
    target: linkOptions({
      to: ROUTES.owedContact,
      params: { contactId: contact.id },
    }),
  }))
}

function envelopeEntries(
  envelopes: readonly EnvelopeSummaryDto[],
): SearchEntry[] {
  return envelopes
    .filter((envelope) => !envelope.archived)
    .map((envelope) => ({
      kind: 'envelope',
      id: envelope.id,
      name: envelope.name,
      mark: <EnvelopeAvatar envelope={envelope} />,
      color: envelopeColor(envelope),
      target: linkOptions({
        to: ROUTES.envelope,
        params: { envelopeId: envelope.id },
      }),
    }))
}

function categoryEntries(categories: readonly CategoryDto[]): SearchEntry[] {
  return categories
    .filter((category) => !category.archivedAt)
    .map((category) => ({
      kind: 'category',
      id: category.id,
      name: category.name,
      mark: <CategoryIcon icon={category.icon} color={category.color} />,
      color: category.color ?? 'var(--chart-other)',
      // Its operations, every month.
      target: linkOptions({
        to: ROUTES.transactions,
        search: { category: category.id, month: ALL_MONTHS },
      }),
    }))
}

const NONE: readonly never[] = []

/**
 * Everything the search can open but the operations (#1570), read from what
 * the pages already load: pages and settings, accounts, subscriptions and
 * fixed costs, people, envelopes, categories. A module switched off brings
 * nothing: its pages leave the list and its route is never asked (ADR 0013).
 */
export function useSearchEntries(): SearchEntry[] {
  const isOn = useModules()
  const typeShown = useAccountTypeShown()
  const accounts = useQuery(accountsQuery)
  const categories = useQuery(categoriesQuery)
  const recurring = useModuleQuery('subscriptions', recurringListQuery)
  const contacts = useModuleQuery('shared-expenses', contactsQuery())
  const envelopes = useModuleQuery('envelopes', envelopesQuery())
  return [
    ...pageEntries(isOn),
    ...accountEntries(accounts.data ?? NONE, typeShown),
    ...subscriptionEntries(recurring.data ?? NONE),
    ...personEntries(contacts.data ?? NONE),
    ...envelopeEntries(envelopes.data ?? NONE),
    ...categoryEntries(categories.data ?? NONE),
  ]
}

/** An operation found by `GET /api/transactions` as a row of the search. */
export interface OperationEntry {
  id: string
  name: string
  mark: ReactNode
  detail: string
  target: Target
}

export const operationMark = (color?: string): ReactNode => (
  <IconDisc size="lg" color={color} tone="tint">
    <ArrowRightLeftIcon />
  </IconDisc>
)

/** Opérations on its month, with the words that find it. */
export const operationTarget = (date: string, name: string): Target =>
  linkOptions({
    to: ROUTES.transactions,
    search: { month: monthOf(date), q: name },
  })

/** What an answer names: its mark, its colour, where it leads. */
export type NamedThing = Pick<SearchEntry, 'mark' | 'color'> &
  Partial<Pick<SearchEntry, 'target'>>

/** A shop has no page: the operations that say its name. */
export const shopThing = (name: string, color = PLAIN): NamedThing => ({
  mark: (
    <IconDisc size="lg" color={color} tone="tint">
      <StoreIcon />
    </IconDisc>
  ),
  color,
  target: linkOptions({
    to: ROUTES.transactions,
    search: { month: ALL_MONTHS, q: name },
  }),
})

export function operationEntry(transaction: TransactionDto): OperationEntry {
  const name = displayLabel(transaction)
  return {
    id: transaction.id,
    name,
    mark: operationMark(),
    detail: `${formatShortDay(transaction.bookingDate)} · ${formatCents(transaction.amountCents)}`,
    target: operationTarget(transaction.bookingDate, name),
  }
}
