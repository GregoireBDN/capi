import type { EmailExpense, NotificationSubject } from '#/email'
import type { NoticeClaim } from './notification-hooks'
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
  /** The shared expenses it is about, between friends. */
  expenses?: EmailExpense[]
  /** Their sum, when there are several. */
  total?: string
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

/** Beyond these, « et 4 autres »: the total still counts them all. */
const MAX_EXPENSES = 10

/**
 * What the email of a notification says, from the phone's title and line.
 * About shared expenses (`claims`), it says everything, amounts included, so
 * that nobody has to open Capi to understand it (the owner, 2026-12-31); a
 * phone's notification never does.
 */
export function noticeEmail(
  kind: string,
  { title, body }: Pick<NotificationMessage, 'title' | 'body'>,
  claims: readonly NoticeClaim[] = [],
): NoticeEmail {
  const known = NOTIFICATION_KINDS[kind]
  const about = OF_KIND[kind] ?? (known ? OF_FAMILY[known.family] : 'digest')
  if (claims.length > 0) {
    return { about, sentence: title, ...inFull(kind, claims) }
  }
  if (body && SAID_BY_THE_BODY.has(kind)) {
    return { about, sentence: body, lines: [] }
  }
  return { about, sentence: title, lines: body ? body.split('\n') : [] }
}

/** The figure that matters: what came back, what is left, or the share. */
function shownCents(kind: string, claim: NoticeClaim): number {
  if (kind === 'friend_repaid') return claim.repaidCents
  if (kind === 'repayment_requested') return claim.remainingCents
  return claim.amountCents
}

const EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

const formatCents = (cents: number) => EUROS.format(cents / 100)

const DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

function inFull(
  kind: string,
  claims: readonly NoticeClaim[],
): Pick<NoticeEmail, 'expenses' | 'total' | 'lines'> {
  const expenses = claims.slice(0, MAX_EXPENSES).map((claim) => {
    const cents = shownCents(kind, claim)
    return {
      // A job cannot always read the title (#750).
      name: claim.title.trim() || 'Une dépense',
      day: DAY.format(new Date(`${claim.bookedOn}T00:00:00Z`)),
      amount: formatCents(cents),
      ...(cents < claim.amountCents
        ? { outOf: `sur ${formatCents(claim.amountCents)}` }
        : {}),
      ...(claim.disputeNote ? { note: `« ${claim.disputeNote} »` } : {}),
    }
  })
  const more = claims.length - expenses.length
  const sum = claims.reduce((all, claim) => all + shownCents(kind, claim), 0)
  return {
    expenses,
    ...(claims.length > 1 ? { total: formatCents(sum) } : {}),
    lines: more > 0 ? [more === 1 ? 'et 1 autre' : `et ${more} autres`] : [],
  }
}
