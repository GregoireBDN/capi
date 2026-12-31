import type { EmailExpense, NotificationSubject } from '#/email'
import {
  NOTIFICATION_KINDS,
  type NotificationFamily,
  type NotificationMessage,
} from './notification-kinds'

/** What a notification's email says, under its blue word. */
interface NoticeEmail {
  about: NotificationSubject
  /** In giant letters. */
  sentence: string
  /** The expenses it is about, between friends. */
  expenses?: EmailExpense[]
  lines: string[]
}

const OF_FAMILY: Record<NotificationFamily, NotificationSubject> = {
  reminders: 'reminder',
  budget: 'budget',
  subscriptions: 'subscription',
  friends: 'owed',
  investments: 'growth',
  security: 'security',
}

/** The friends' kinds that are not about a shared expense. */
const OF_KIND: Readonly<Record<string, NotificationSubject>> = {
  link_requested: 'friends',
  invitation_accepted: 'friends',
  shared_budget_changed: 'shared',
}

/**
 * Kinds whose second line on a phone already says it all (« Budget Courses
 * dépassé » under « Budget dépassé »): the email says that line alone.
 */
const SAID_BY_THE_BODY: ReadonlySet<string> = new Set([
  'note_my_day',
  'close_month',
  'prepare_budget',
  'to_review',
  'repayments_to_link',
  'budget_almost_reached',
  'budget_over',
  'ahead_of_month',
  'month_end_below_threshold',
  'envelope_filled',
  'envelope_due',
  'gift_card_expiring',
  'debit_tomorrow',
  'expected_not_arrived',
  'price_changed',
  'subscription_detected',
  'prepaid_renewal',
  'investment_values',
  'wallet_sync_failed',
])

/** Kinds whose lines are the expenses `claimLines` wrote. */
const ABOUT_EXPENSES: ReadonlySet<string> = new Set([
  'repayment_requested',
  'friend_repaid',
  'shared_expense_added',
])

/** What the email of a notification says, from the phone's title and line. */
export function noticeEmail(
  kind: string,
  { title, body }: Pick<NotificationMessage, 'title' | 'body'>,
): NoticeEmail {
  const known = NOTIFICATION_KINDS[kind]
  const about = OF_KIND[kind] ?? (known ? OF_FAMILY[known.family] : 'digest')
  const lines = body ? body.split('\n') : []
  if (body && SAID_BY_THE_BODY.has(kind)) {
    return { about, sentence: body, lines: [] }
  }
  const read = ABOUT_EXPENSES.has(kind) ? readExpenses(lines) : null
  return { about, sentence: title, ...(read ?? { lines }) }
}

/** « 19 nov. » → « 19 novembre », for the twelve months. */
const LONG_MONTHS = new Map(
  Array.from({ length: 12 }, (_, month) => {
    const day = new Date(Date.UTC(2026, month, 1))
    const name = (style: 'short' | 'long') =>
      new Intl.DateTimeFormat('fr-FR', {
        month: style,
        timeZone: 'UTC',
      }).format(day)
    return [name('short'), name('long')] as const
  }),
)

const CLAIM_LINE = /^(?:(.+) · )?(\d{1,2}) (\S+)$/
const MORE_LINE = /^et \d+ autres?$/

/**
 * The lines of `claimLines` read back as expenses, « et 2 autres » left as a
 * line; null when one is not of its own.
 */
function readExpenses(
  lines: readonly string[],
): Required<Pick<NoticeEmail, 'expenses' | 'lines'>> | null {
  const expenses: EmailExpense[] = []
  const rest: string[] = []
  for (const line of lines) {
    const [, title, date, month] = CLAIM_LINE.exec(line) ?? []
    const long = LONG_MONTHS.get(month)
    if (long) {
      expenses.push({
        // A job cannot read the title (#750).
        name: title ?? 'Une dépense',
        day: `${date === '1' ? '1er' : date} ${long}`,
      })
    } else if (MORE_LINE.test(line)) rest.push(line)
    else return null
  }
  return expenses.length > 0 ? { expenses, lines: rest } : null
}
