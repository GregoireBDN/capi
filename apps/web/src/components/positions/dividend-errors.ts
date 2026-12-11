import { parseAmountToCents } from '#/components/accounts'

export interface DividendErrors {
  paidOn?: string
  amount?: string
}

/** Field errors of the dividend editor; empty when it can be saved. */
export function dividendErrors(
  values: { paidOn: string; amount: string },
  today: string,
): DividendErrors {
  const errors: DividendErrors = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.paidOn))
    errors.paidOn = 'Indiquez une date'
  else if (values.paidOn > today)
    errors.paidOn = 'La date ne peut pas être dans le futur'
  const cents = parseAmountToCents(values.amount)
  if (values.amount.trim() === '') errors.amount = 'Indiquez le montant'
  else if (cents === null) errors.amount = 'Montant invalide (ex. 12,34)'
  else if (cents <= 0) errors.amount = 'Le montant doit être positif'
  return errors
}
