import { monthOf } from '#/common/calendar'
import type {
  AssistantActionSubject,
  AssistantActionVerb,
} from '#/database/schema'

/** What a write route hands the journal: its path, body and answer. */
export interface JournalSource {
  params: Record<string, string | undefined>
  body: unknown
  result: unknown
}

/** One journal entry, before the access and the time are added. */
export interface JournalEntry {
  subject: AssistantActionSubject
  verb: AssistantActionVerb
  rowCount: number
  rowIds: string[]
  month?: string
}

type Describe = (source: JournalSource) => JournalEntry

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A field of an object answer or body, if it is one. */
function field(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)[key]
    : undefined
}

/** Only ids: anything else a body or an answer holds never reaches the journal. */
function ids(...values: unknown[]): string[] {
  const flat = values.flatMap((value) =>
    Array.isArray(value) ? value : [value],
  )
  return [
    ...new Set(
      flat.filter(
        (value): value is string =>
          typeof value === 'string' && UUID.test(value),
      ),
    ),
  ]
}

function count(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : fallback
}

/** The row the path names (`:id`). */
const onPath =
  (
    subject: AssistantActionSubject,
    verb: AssistantActionVerb,
    param = 'id',
  ): Describe =>
  ({ params }) => {
    const rowIds = ids(params[param])
    return { subject, verb, rowCount: 1, rowIds }
  }

/** The row the answer is (`{ id }`), a new one. */
const answered =
  (subject: AssistantActionSubject, verb: AssistantActionVerb): Describe =>
  ({ result }) => ({
    subject,
    verb,
    rowCount: 1,
    rowIds: ids(field(result, 'id')),
  })

/** A month review (`:month`, `2026-11`). */
const month =
  (verb: AssistantActionVerb): Describe =>
  ({ params }) => {
    const value = params.month ?? ''
    return {
      subject: 'months',
      verb,
      rowCount: 1,
      rowIds: [],
      ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(value)
        ? { month: `${value}-01` }
        : {}),
    }
  }

/** Something noted in a fuel share's month (`:id` the share). */
const fuelNoted: Describe = ({ params, body }) => {
  const day = field(body, 'tripOn') ?? field(body, 'month')
  const value = typeof day === 'string' ? monthOf(day) : ''
  return {
    subject: 'owed',
    verb: 'added',
    rowCount: 1,
    rowIds: ids(params.id),
    ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? { month: `${value}-01` } : {}),
  }
}

/** An account's figures (holdings, snapshots, invested amount, positions). */
const accountValued = onPath('accounts', 'valued')

/**
 * Every route a token may write with (`TOKEN_MUTATING_ROUTES` at `write`),
 * and the entry it leaves in the journal (#1058). `app.routes.spec.ts`
 * fails when a write route is missing here, so a new one is journaled.
 */
export const JOURNAL_ROUTES: Readonly<Record<string, Describe>> = {
  'PATCH /api/categorization-rules/:id': onPath('rules', 'changed'),
  // #1249: a payment captured on the phone leaves « Paiements notés ».
  'POST /api/capture/:id/confirm': onPath('transactions', 'confirmed'),
  'POST /api/categorization-rules': answered('rules', 'added'),
  'POST /api/categorization-rules/apply': ({ result }) => ({
    subject: 'transactions',
    verb: 'categorized',
    rowCount: count(field(result, 'updated'), 0),
    rowIds: [],
  }),
  'PATCH /api/month-close/:month': month('reviewed'),
  'POST /api/month-close/:month/close': month('closed'),
  'PATCH /api/recurring/:id': onPath('subscriptions', 'changed'),
  'POST /api/recurring/:id/plan': onPath('subscriptions', 'changed'),
  'PUT /api/recurring/:id/share': onPath('subscriptions', 'shared'),
  'POST /api/recurring/confirm': ({ body, result }) => {
    const rowIds = ids(field(body, 'ids'))
    return {
      subject: 'subscriptions',
      verb: 'confirmed',
      rowCount: count(field(result, 'confirmedCount'), rowIds.length),
      rowIds,
    }
  },
  'POST /api/recurring/detect': ({ result }) => ({
    subject: 'subscriptions',
    verb: 'detected',
    rowCount:
      count(field(result, 'createdCount'), 0) +
      count(field(result, 'updatedCount'), 0) +
      count(field(result, 'removedCount'), 0),
    rowIds: [],
  }),
  'PATCH /api/transactions/:id': onPath('transactions', 'changed'),
  'PATCH /api/transactions/manual/:id': onPath('transactions', 'changed'),
  // The bank row kept, which took the expected charge's place.
  'POST /api/transactions/:id/merge': answered('transactions', 'changed'),
  'PUT /api/transactions/:id/splits': onPath('transactions', 'split'),
  'POST /api/transactions/manual': answered('transactions', 'added'),
  'POST /api/transactions/bulk-update': ({ body, result }) => {
    const rowIds = ids(field(body, 'ids'))
    return {
      subject: 'transactions',
      verb: 'changed',
      rowCount: count(field(result, 'updated'), rowIds.length),
      rowIds,
    }
  },
  'POST /api/accounts/:id/holdings': accountValued,
  'PUT /api/accounts/:id/holdings/:holdingId': accountValued,
  'POST /api/accounts/:id/snapshots/bulk': ({ params, result }) => ({
    subject: 'accounts',
    verb: 'valued',
    rowCount:
      count(field(result, 'created'), 0) + count(field(result, 'updated'), 0),
    rowIds: ids(params.id),
  }),
  'PUT /api/accounts/:id/snapshots/:date': accountValued,
  'PUT /api/accounts/:id/invested-base': accountValued,
  'PUT /api/accounts/:id/positions/statements/:asOf': accountValued,
  'POST /api/envelopes': answered('envelopes', 'added'),
  'POST /api/envelopes/:id/top-up': onPath('envelopes', 'topped_up'),
  'POST /api/envelopes/:id/transactions': onPath('envelopes', 'attached'),
  'PUT /api/envelopes/:id/estimate': onPath('envelopes', 'changed'),
  'POST /api/imports/preview': answered('imports', 'previewed'),
  'POST /api/imports/:id/commit': ({ params, result }) => ({
    subject: 'imports',
    verb: 'committed',
    rowCount: count(field(field(result, 'counts'), 'inserted'), 0),
    rowIds: ids(params.id),
  }),
  'PUT /api/budgets/:categoryId': ({ result }) => ({
    subject: 'budgets',
    verb: 'changed',
    rowCount: 1,
    rowIds: ids(field(result, 'id')),
  }),
  'PUT /api/savings/target': () => ({
    subject: 'savings',
    verb: 'changed',
    rowCount: 1,
    rowIds: [],
  }),
  // A share or a debt is a transaction of its own (#359).
  'POST /api/receivables': answered('transactions', 'shared'),
  'POST /api/receivables/debts': answered('transactions', 'added'),
  'POST /api/receivables/payments': ({ result }) => {
    const payments = field(result, 'payments')
    return {
      subject: 'owed',
      verb: 'repaid',
      rowCount: Array.isArray(payments) ? payments.length : 0,
      rowIds: [],
    }
  },
  'POST /api/receivables/:id/forgive': onPath('owed', 'forgiven'),
  'POST /api/contact-charges': answered('owed', 'shared'),
  // #1155: a trip, « + trajet » or « Sans voiture » in a fuel share's month.
  'POST /api/fuel/shares/:id/trips': fuelNoted,
  'POST /api/fuel/shares/:id/extras': fuelNoted,
  'POST /api/fuel/shares/:id/away': fuelNoted,
  'POST /api/payslips': answered('payslips', 'added'),
  'POST /api/documents': answered('documents', 'filed'),
}

/** The entry a write route leaves, `null` for a route not journaled. */
export function journalEntryOf(
  route: string,
  source: JournalSource,
): JournalEntry | null {
  const describe = JOURNAL_ROUTES[route]
  if (!describe) return null
  return describe(source)
}
