import type { CashField } from './profile.types'

/**
 * Header keys (see `headerKey`) that name a cash field, tried in this order;
 * a column goes to one field only.
 */
const CASH_HINTS: [CashField, (key: string) => boolean][] = [
  ['valueDate', (k) => k.includes('valeur') || k.includes('value date')],
  [
    'date',
    (k) => k.startsWith('date') || k === 'jour' || k.includes('booking'),
  ],
  ['debit', (k) => k.includes('debit')],
  ['credit', (k) => k.includes('credit')],
  ['amount', (k) => k.includes('montant') || k.includes('amount')],
  ['balance', (k) => k.includes('solde') || k.includes('balance')],
  [
    'label',
    (k) =>
      [
        'libelle',
        'label',
        'description',
        'intitule',
        'detail',
        'operation',
      ].some((word) => k.includes(word)),
  ],
]

/** Field → position of the column its name suggests. */
export type CashColumnGuess = Partial<Record<CashField, number>>

/**
 * The columns a header's names suggest. One signed amount, or a debit and a
 * credit column: never a mix.
 */
export function guessCashColumns(keys: string[]): CashColumnGuess {
  const columns: CashColumnGuess = {}
  const taken = new Set<number>()
  for (const [field, matches] of CASH_HINTS) {
    const index = keys.findIndex((key, i) => !taken.has(i) && matches(key))
    if (index === -1) continue
    columns[field] = index
    taken.add(index)
  }
  if (columns.debit !== undefined && columns.credit !== undefined) {
    delete columns.amount
  } else {
    delete columns.debit
    delete columns.credit
  }
  return columns
}

/** Whether the names give all a bank row needs: date, label, amount. */
export function namesCashRow(columns: CashColumnGuess): boolean {
  return (
    columns.date !== undefined &&
    columns.label !== undefined &&
    (columns.amount !== undefined || columns.debit !== undefined)
  )
}
