/**
 * Demo « Musicly » (#938): 7,99 € by card on the 1st of every month,
 * followed as a subscription; this month the bank cut the merchant
 * (« PAIEMENT CB … PARIS 7,99 EUR »), filed under Abonnements by hand, so
 * Abonnements offers it as « Musicly ? ».
 */

/** Its rules: the cut label is filed under Abonnements too. */
export const MUSICLY_RULES = [
  { pattern: 'MUSICLY', slug: 'subscriptions', merchant: 'Musicly' },
  { pattern: 'PARIS 7,99 EUR', slug: 'subscriptions' },
]

/** Its charge of `month` (`YYYY-MM`), `fromEnd` months before the last. */
export function musiclyCharge(month: string, fromEnd: number) {
  const bookingDate = `${month.slice(0, 7)}-01`
  const label = `PAIEMENT CB 01${month.slice(5, 7)} PARIS`
  const merchant = fromEnd === 0 ? '7,99 EUR' : 'MUSICLY'
  return {
    bookingDate,
    amountCents: -799,
    rawLabel: `${label} ${merchant} CARTE 4242`,
  }
}
