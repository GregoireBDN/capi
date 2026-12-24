/** Where a captured line came from. */
export type CaptureSource =
  | 'apple_pay'
  | 'dictation'
  | 'screenshot'
  | 'photo'
  | 'claude'
  | 'offline'

/** What of a captured line its amount is read from. */
interface CapturedAmount {
  amountCents: number
  capturedAmount: string | null
  capturedCurrency: string | null
}

/** How a line was captured, said in one word (its disc carries the icon). */
export const SOURCE_LABELS: Record<CaptureSource, string> = {
  apple_pay: 'Apple Pay',
  dictation: 'Dictée',
  screenshot: 'Capture d’écran',
  photo: 'Photo',
  claude: 'Claude',
  offline: 'Hors ligne',
}

/** Money back (a leading `-` when captured) is income; the rest an expense. */
export function captureKind(line: CapturedAmount): 'income' | 'expense' {
  const sign =
    line.amountCents !== 0
      ? Math.sign(line.amountCents)
      : line.capturedAmount?.startsWith('-')
        ? -1
        : 1
  return sign > 0 ? 'income' : 'expense'
}

/** The whole part only: an integer, never a float. */
const wholePart = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/**
 * A foreign capture's amount as typed (#1019 converts it later), signed
 * like the euro amounts: `-12.400` USD → « −12,40 USD ». Display only:
 * never summed.
 */
export function foreignAmount(line: CapturedAmount): string | null {
  if (line.capturedAmount === null || line.capturedCurrency === null)
    return null
  const [whole, fraction = ''] = line.capturedAmount.replace('-', '').split('.')
  const digits = fraction.replace(/0+$/, '').padEnd(2, '0')
  const sign = line.capturedAmount.startsWith('-') ? '\u2212' : '+'
  return `${sign}${wholePart.format(BigInt(whole))},${digits}\u00a0${line.capturedCurrency}`
}

/** What a payment card draws on: a current account, meal vouchers, a gift card. */
const CARD_TYPES: ReadonlySet<string> = new Set([
  'checking',
  'meal_voucher',
  'gift_card',
])

/** The accounts a card can pay from: open ones a card draws on. */
export function cardAccounts<
  TAccount extends { type: string; archivedAt: string | null },
>(accounts: readonly TAccount[]): TAccount[] {
  return accounts.filter(
    (account) => account.archivedAt === null && CARD_TYPES.has(account.type),
  )
}
