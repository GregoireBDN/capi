/**
 * A transfer that looks like a repayment (#359) or charges paid ahead
 * (#1038): what one tap links, and how it is said. « À revoir » on the web,
 * « À faire » on the web and the phone (#1868).
 */

import { formatCents, formatWholeEuros } from './money'

interface FoundCharge {
  recurringItemId: string
  month: string
  expectedCents: number
  receivedCents: number
}

export interface RepaymentFound {
  contactName: string
  direction: 'owed_to_me' | 'i_owe'
  /** The transfer's own amount. */
  amountCents: number
  links: readonly { amountCents: number }[]
  charges: readonly FoundCharge[]
}

/** « 40 € », « 40,50 € »: cents only when there are some. */
const short = (cents: number) =>
  cents % 100 === 0 ? formatWholeEuros(cents) : formatCents(cents)

/** What the transfer pays. */
export const foundCents = ({
  charges,
  amountCents,
  links,
}: Pick<RepaymentFound, 'charges' | 'amountCents' | 'links'>): number =>
  charges.length > 0
    ? Math.abs(amountCents)
    : links.reduce((sum, link) => sum + link.amountCents, 0)

/** What is left to pay ahead on each charge. */
export const chargesPaid = (charges: readonly FoundCharge[]) =>
  charges.map((charge) => ({
    recurringItemId: charge.recurringItemId,
    month: charge.month,
    amountCents: charge.expectedCents - charge.receivedCents,
  }))

/** The key's words, whose name it is, and what is said once linked. */
export const foundWords = (found: RepaymentFound) => {
  const ahead = found.charges.length > 0
  const { contactName } = found
  return {
    name:
      found.direction === 'owed_to_me' ? contactName : `Pour ${contactName}`,
    key: ahead ? 'C’est réglé d’avance' : 'C’est remboursé',
    said: (linkedCents: number) =>
      ahead
        ? `Réglé d’avance · ${formatCents(linkedCents)}, ${contactName}`
        : `${short(linkedCents)} remboursés · ${contactName}`,
  }
}
