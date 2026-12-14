/** Checks of a transaction entered by hand from Claude (#536). */
import type { AccountDto } from '../api/types.js'
import { frenchDate, parseEuros } from '../format.js'
import { ToolInputError } from './tool.js'

const MANUAL_AMOUNT_MAX_CENTS = 100_000_000

/** The account the API picks when none is given: the oldest open checking one. */
export function defaultAccount(accounts: AccountDto[]): AccountDto {
  const account = accounts
    .filter((a) => a.type === 'checking' && !a.archivedAt)
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )[0]
  if (!account) {
    throw new ToolInputError(
      'Aucun compte courant ouvert : précisez le compte (account).',
    )
  }
  return account
}

export function parseAmount(amount: string) {
  const parsed = parseEuros(amount)
  if (!parsed || parsed.cents < 1 || parsed.cents > MANUAL_AMOUNT_MAX_CENTS) {
    throw new ToolInputError(
      `Montant « ${amount} » invalide : un montant en euros, au plus deux décimales (ex. 12,50), entre 0,01 € et 1 000 000 €.`,
    )
  }
  return parsed
}

export function checkPastDate(date: string, today: string): string {
  if (date > today) {
    throw new ToolInputError(
      `Le ${frenchDate(date)} est dans le futur : une opération saisie à la main a une date passée ou aujourd'hui.`,
    )
  }
  return date
}

/** Accounts that take a transaction typed by hand (a gift card: #941). */
const MANUAL_ACCOUNT_TYPES: readonly string[] = [
  'checking',
  'savings',
  'meal_voucher',
  'gift_card',
]

/** Manual transactions go on open checking, savings, meal-voucher or gift card accounts. */
export function checkManualAccount(account: AccountDto): AccountDto {
  if (account.archivedAt || !MANUAL_ACCOUNT_TYPES.includes(account.type)) {
    throw new ToolInputError(
      `« ${account.name} » n'est pas un compte courant, d'épargne, de titres-restaurant ou une carte cadeau ouverte : les opérations saisies à la main vont sur ces comptes.`,
    )
  }
  return account
}
