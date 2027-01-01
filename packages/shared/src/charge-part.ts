import { centsToInput, parseEurosToCents } from './amounts'
import type { FigureSlice } from './figure-bar'
import { formatCents } from './money'
import { divideHalfEven } from './shares'
import type { Person } from './shares'
import { amountSlices, HALF_BPS, percentText, WHOLE_BPS } from './usual-share'

/**
 * Someone's part of each charge of a subscription (#1879): a percentage,
 * their usual one first, or a fixed amount. One for « Nouvel abonnement »
 * and the « Partager » of one already followed, on the web and the phone.
 */
export interface ChargePart {
  how: 'percent' | 'amount'
  bps: number
  /** What is typed for a fixed amount. */
  amount: string
}

/** A subscription's own share, as the API says it. */
interface OwnShare {
  contactId: string
  contactName: string
  bps: number | null
  amountCents: number | null
}

/** What the rules read of who shares a recurring item. */
export interface SharedItem {
  share: OwnShare | null
  /** The people its category is shared with, when it follows it. */
  categoryParts: readonly { contactName: string; bps: number }[]
  ownMonthlyEquivalentCents: number
}

/** The part someone just chosen starts from: their usual one. */
export const usualPart = (bps = HALF_BPS): ChargePart => ({
  how: 'percent',
  bps,
  amount: '',
})

/** The part saved, or nothing chosen yet. */
export function savedPart(share: OwnShare | null): ChargePart {
  if (!share) return usualPart()
  return share.bps === null
    ? {
        how: 'amount',
        bps: HALF_BPS,
        amount: centsToInput(share.amountCents ?? 0),
      }
    : usualPart(share.bps)
}

/** The part of a person picked: what is saved is theirs, else the usual. */
export function partFor(
  person: Person,
  share: OwnShare | null,
  contacts: readonly { id: string; usualShareBps: number }[],
): ChargePart {
  if (share && share.contactId === person.contactId) return savedPart(share)
  return usualPart(
    contacts.find(({ id }) => id === person.contactId)?.usualShareBps,
  )
}

/** The part as the API takes it. */
export const partBody = ({
  how,
  bps,
  amount,
}: ChargePart): { bps: number } | { amountCents: number } =>
  how === 'percent' ? { bps } : { amountCents: parseEurosToCents(amount) ?? 0 }

/** What the part is of one charge, never more than the charge. */
export function partCents(part: ChargePart, chargeCents: number): number {
  const body = partBody(part)
  return 'bps' in body
    ? divideHalfEven(chargeCents * body.bps, WHOLE_BPS)
    : Math.min(body.amountCents, chargeCents)
}

/** Whether nothing is typed for a fixed amount. */
export const partMissing = (part: ChargePart): boolean =>
  part.how === 'amount' && (parseEurosToCents(part.amount) ?? 0) <= 0

/** The bar of one charge, « Toi 7,79 € | Camille 5,20 € ». */
export const partSlices = (
  part: ChargePart,
  name: string,
  chargeCents: number,
): FigureSlice[] =>
  amountSlices(chargeCents, [
    { name, amountCents: partCents(part, chargeCents) },
  ])

/** « 40 % » or « 5,00 € », what a row says of the part. */
export const partText = (part: ChargePart): string => {
  const body = partBody(part)
  return 'bps' in body ? percentText(body.bps) : formatCents(body.amountCents)
}

/** Who pays a part of each charge, on their own or by its category. */
export const sharedNames = ({
  share,
  categoryParts,
}: Pick<SharedItem, 'share' | 'categoryParts'>): string[] =>
  share ? [share.contactName] : categoryParts.map((part) => part.contactName)

/** « Alex, Camille et Sam »; the phone's engine has no `Intl.ListFormat`. */
const together = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`

/** « Avec Camille · ta part 7,79 € / mois », null when it is not shared. */
export function withWhom(item: SharedItem): string | null {
  const names = sharedNames(item)
  if (names.length === 0) return null
  return `Avec ${together(names)} · ta part ${formatCents(item.ownMonthlyEquivalentCents)} / mois`
}

/**
 * « Partagé avec Camille · ta part 50 % · 400,00 € / mois » (#359): an item
 * shared with someone, and the owner's part of it.
 */
export function shareText(item: SharedItem): string | null {
  const names = sharedNames(item)
  if (names.length === 0) return null
  const { share, categoryParts } = item
  const others = share
    ? share.bps
    : categoryParts.reduce((sum, { bps }) => sum + bps, 0)
  const part =
    others === null
      ? `${formatCents(share?.amountCents ?? 0)} pour ${names[0]}`
      : `ta part ${percentText(WHOLE_BPS - others)}`
  return `Partagé avec ${together(names)} · ${part} · ${formatCents(item.ownMonthlyEquivalentCents)} / mois`
}
