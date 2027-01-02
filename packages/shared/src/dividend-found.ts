/**
 * The dividends Capi found on the titles held (#1658), as « À faire » shows
 * them on the web and the phone, one at a time. Quantities and amounts per
 * share are exact decimal text, never a float; amounts integer cents.
 */
import { formatQuantity } from './crypto-format'
import { maskAmount } from './discreet'
import type { PanelFact } from './panel-facts'
import { formatShortDay } from './period'

/** One of `GET /dividends/proposals`, and what « À faire » passes it by. */
export interface DividendFound {
  announcedId: string
  accountId: string
  accountName: string
  paidOn: string
  quantity: string
  /** Before tax, in `currency`. */
  amountPerShare: string
  currency: string
}

/** Each with its id: one dividend is one thing to do on each account. */
export const withIds = <TFound extends DividendFound>(
  found: readonly TFound[],
) => found.map((one) => ({ ...one, id: `${one.accountId}:${one.announcedId}` }))

/** « Dividende du 3 déc. ». */
export const foundDay = (
  { paidOn }: Pick<DividendFound, 'paidOn'>,
  today: string,
) => `Dividende du ${formatShortDay(paidOn, today.slice(0, 4))}`

const SIGNS: Partial<Record<string, string>> = { EUR: '€', USD: '$', GBP: '£' }
const CENTS = 2

/** « 5,50 € », « 0,385 € », « 0,26 $ ». */
function perShare({
  amountPerShare,
  currency,
}: Pick<DividendFound, 'amountPerShare' | 'currency'>): string {
  const [whole, fraction = ''] = formatQuantity(amountPerShare).split(',')
  return maskAmount(
    `${whole},${fraction.padEnd(CENTS, '0')}\u00a0${SIGNS[currency] ?? currency}`,
  )
}

/** « Avant impôt · 3 × 5,50 € »: how the amount was found. */
export const beforeTax = (found: DividendFound): PanelFact => ({
  label: 'Avant impôt',
  value: `${formatQuantity(found.quantity)} × ${perShare(found)}`,
})

/** What the card says under its figure: its account too when it is on two. */
export function foundFacts(
  found: DividendFound,
  all: readonly DividendFound[],
): PanelFact[] {
  const twice = all.some(
    (other) =>
      other.announcedId === found.announcedId &&
      other.accountId !== found.accountId,
  )
  return twice
    ? [beforeTax(found), { label: 'Compte', value: found.accountName }]
    : [beforeTax(found)]
}
