import {
  contactChargesControllerCreate,
  contactChargesControllerStop,
} from '#/api'
import type { CreateContactChargeDto, TransactionDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { createDebt } from './queries'
import { unwrap } from '#/lib/queries'

/**
 * Charges a contact pays every month (#1027): « Quelqu’un a payé pour moi »
 * « Chaque mois », its debt written by Capi on that day each month.
 */
const createContactCharge = (body: CreateContactChargeDto) =>
  unwrap(contactChargesControllerCreate({ body, throwOnError: false }))
export const stopContactCharge = (id: string) =>
  unwrap(contactChargesControllerStop({ path: { id }, throwOnError: false }))

/**
 * Saves « Quelqu’un a payé pour moi »: once (the debt's transaction), or
 * « Chaque mois » (null: Capi writes the debts).
 */
export function saveDebt(
  body: CreateContactChargeDto,
  monthly: boolean,
): Promise<TransactionDto | null> {
  return monthly ? createContactCharge(body).then(() => null) : createDebt(body)
}

/** « 15,00 € », « 15,00 € / mois » when it comes back every month. */
export function owedText(cents: number, monthly: boolean): string {
  return monthly ? `${formatCents(cents)} / mois` : formatCents(cents)
}
