import { DAY_MS } from './durations'
import { formatCents } from './money'

/**
 * One item of « Dépenses partagées » (#359): what its panel says and which
 * transfers can repay it. The web and the phone app read the same.
 */

/** What the panel reads of an item. */
interface OwedItem {
  direction: 'owed_to_me' | 'i_owe'
  contactName: string
  label: string
  income: boolean
  leftCents: number
  shared: { notedBy: 'me' | 'them'; state: string; removed: boolean } | null
}

/**
 * What the item is, in a few words (#950: the panel's one line of context):
 * « Sa part de CAF », « Payé pour vous : Concert ».
 */
export function contextText(
  item: Pick<OwedItem, 'direction' | 'income' | 'label'>,
): string {
  if (item.direction === 'i_owe' && !item.income) {
    return `Payé pour vous : ${item.label}`
  }
  return `Sa part de ${item.label}`
}

/** « Nouveau »: noted by the other, not answered yet. */
export function isNewForMe(item: Pick<OwedItem, 'shared'>): boolean {
  return (
    item.shared?.notedBy === 'them' &&
    item.shared.state === 'new' &&
    !item.shared.removed
  )
}

/** The key that lets go of what is left, by who lets go (#437). */
export function forgiveLabel(
  item: Pick<OwedItem, 'direction' | 'income' | 'contactName'>,
): string {
  if (item.direction === 'owed_to_me') return 'Je lui laisse'
  return item.income
    ? `${item.contactName} me laisse sa part`
    : `${item.contactName} me l’offre`
}

/** What letting go of `cents` changes, under the amount. */
export function forgiveHint(
  item: Pick<OwedItem, 'direction' | 'income' | 'contactName' | 'leftCents'>,
  cents: number,
): string {
  const ok = cents > 0 && cents <= item.leftCents
  const gone = formatCents(ok ? cents : 0)
  const rest = ok ? item.leftCents - cents : 0
  if (item.direction === 'owed_to_me') {
    const still =
      rest > 0
        ? ` ; ${item.contactName} vous doit encore ${formatCents(rest)}`
        : ''
    return `${gone} reviennent dans vos dépenses du mois de la dépense${still}. « Réclamer à nouveau » annule.`
  }
  const still = rest > 0 ? ` ; vous lui devez encore ${formatCents(rest)}` : ''
  return item.income
    ? `${gone} reviennent dans vos revenus${still}.`
    : `${gone} sortent de vos dépenses : c’était un cadeau${still}.`
}

/** What a transfer's room is read from. */
export interface RepaymentRow {
  id: string
  accountId: string | null
  amountCents: number
  repayments: readonly { amountCents: number }[]
  shares: readonly { direction: string; amountCents: number }[]
  splits: readonly unknown[]
}

/** What is still free on a transfer: not marked repaid, not shared. */
export function freeOn(transaction: RepaymentRow): number {
  const linked = transaction.repayments.reduce((s, r) => s + r.amountCents, 0)
  // Shares take room on their own side: owed on money out, owed by the
  // owner on money in (#950).
  const side = transaction.amountCents < 0 ? 'owed_to_me' : 'i_owe'
  const shared =
    transaction.accountId === null
      ? 0
      : transaction.shares
          .filter((s) => s.direction === side)
          .reduce((s, r) => s + r.amountCents, 0)
  return Math.abs(transaction.amountCents) - linked - shared
}

/** `YYYY-MM-DD` `days` before `day`, without time zones. */
export function daysBefore(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d - days))
  return date.toISOString().slice(0, 10)
}

/**
 * The transfers that can repay the item: money in (or out, for what the
 * owner owes) on his accounts, with room left, never its own expense nor a
 * split one.
 */
export function repaymentCandidates<TRow extends RepaymentRow>(
  item: { direction: 'owed_to_me' | 'i_owe'; transactionId: string },
  transactions: readonly TRow[],
): TRow[] {
  const incoming = item.direction === 'owed_to_me'
  return transactions.filter(
    (t) =>
      t.accountId !== null &&
      t.id !== item.transactionId &&
      t.splits.length === 0 &&
      (incoming ? t.amountCents > 0 : t.amountCents < 0) &&
      freeOn(t) > 0,
  )
}

const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })

/** « aujourd’hui », « hier », « il y a 3 j » (Paris days): when he last asked. */
export function askedWhen(at: string, now: Date = new Date()): string {
  const days = Math.round(
    (Date.parse(parisDay.format(now)) -
      Date.parse(parisDay.format(new Date(at)))) /
      DAY_MS,
  )
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  return `il y a ${days} j`
}
