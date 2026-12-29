const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 0,
})
const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
})

/** « 12 fois », « 2,5 fois ». */
export const timesWords = (count: number) => `${oneDecimal.format(count)} fois`

/** « 34 % ». */
export const shareWords = (share: number) => percent.format(share)

/** « 100 € », as the question said it: never a figure of the user's. */
export const eurosWords = (cents: number) => euros.format(cents / 100)

/** « 1 budget », « 3 budgets ». */
export const countWords = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count > 1 ? many : one}`
