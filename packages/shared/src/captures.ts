import { formatShortDay } from './period'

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

/**
 * The page where they wait (#1017), named by what is there: the owner
 * refused « À confirmer » (#1555).
 */
export const CAPTURED_PAGE = {
  title: 'Paiements notés',
  subtitle: 'Sur le téléphone',
  empty: 'Rien à classer',
} as const

/** How a line was captured, said in one word (its disc carries the icon). */
export const SOURCE_LABELS: Record<CaptureSource, string> = {
  apple_pay: 'Apple Pay',
  dictation: 'Dictée',
  screenshot: 'Capture d’écran',
  photo: 'Photo',
  claude: 'Claude',
  offline: 'Hors ligne',
}

/** Why a payment was maybe declined (#1865). */
export type DeclinedDoubt = 'paid_again' | 'not_at_bank'

const DOUBT_WORDS: Record<DeclinedDoubt, string> = {
  paid_again: 'Repayé juste après',
  not_at_bank: 'Absent du relevé',
}

/** « 4 oct. · Repayé juste après »: under a payment maybe declined. */
export const doubtWords = (
  line: { day: string; doubt: DeclinedDoubt },
  year: string,
): string => `${formatShortDay(line.day, year)} · ${DOUBT_WORDS[line.doubt]}`

/**
 * The lines of « Paiements notés » (#1865): those maybe declined, asked about
 * first, and those to file. One kept comes back among these when it has no
 * place yet.
 */
export function splitCaptures<TLine extends { doubt: DeclinedDoubt | null }>(
  lines: readonly TLine[],
) {
  type Doubted = TLine & { doubt: DeclinedDoubt }
  const isDoubted = (line: TLine): line is Doubted => line.doubt !== null
  return {
    doubted: lines.filter(isDoubted),
    toFile: lines.filter((line) => !isDoubted(line)),
  }
}

/** Money back (a leading `-` when captured), never a spending. */
export function isMoneyIn(line: CapturedAmount): boolean {
  const sign =
    line.amountCents !== 0
      ? Math.sign(line.amountCents)
      : line.capturedAmount?.startsWith('-')
        ? -1
        : 1
  return sign > 0
}

/**
 * The kinds a line can be filed in, the likeliest first: money in is an
 * income, or a refund in the category it pays back (#1834).
 */
export function captureKinds(
  line: CapturedAmount,
): readonly ('income' | 'expense')[] {
  return isMoneyIn(line) ? ['income', 'expense'] : ['expense']
}

/**
 * The whole part in threes, as French writes it (a narrow no-break space).
 * By hand, on the digits: a float would round a long amount, and the
 * phone's engine (Hermes) refuses a BigInt in `Intl.NumberFormat`.
 */
function inThrees(whole: string): string {
  const digits = whole.replace(/^0+(?=\d)/, '')
  return digits.replace(/\B(?=(\d{3})+$)/g, '\u202f')
}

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
  return `${sign}${inThrees(whole)},${digits}\u00a0${line.capturedCurrency}`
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
