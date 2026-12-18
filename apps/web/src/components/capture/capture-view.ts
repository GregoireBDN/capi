import type {
  CaptureInboxLineDto,
  CaptureSource,
  CategoryDto,
  TransactionKind,
} from '#/api/types.gen'

/** Discs under a captured line: its rule's category, then the most used. */
export const DISCS_MAX = 4

/** How a line was captured, said in one word (its disc carries the icon). */
export const SOURCE_LABELS: Record<CaptureSource, string> = {
  apple_pay: 'Apple Pay',
  dictation: 'Dictée',
  screenshot: 'Capture d’écran',
  photo: 'Photo',
  claude: 'Claude',
}

/** Money back (a leading `-` when captured) is income; the rest an expense. */
export function captureKind(line: CaptureInboxLineDto): TransactionKind {
  const sign =
    line.amountCents !== 0
      ? Math.sign(line.amountCents)
      : line.capturedAmount?.startsWith('-')
        ? -1
        : 1
  return sign > 0 ? 'income' : 'expense'
}

/**
 * The categories offered in one tap: the one a rule already gave the line
 * first, then the kind's most used (`GET /api/transactions/manual/suggestions`),
 * open ones only, at most `DISCS_MAX`.
 */
export function discCategories(
  line: CaptureInboxLineDto,
  mostUsedIds: readonly string[],
  categories: readonly CategoryDto[],
): CategoryDto[] {
  const kind = captureKind(line)
  const byId = new Map(categories.map((category) => [category.id, category]))
  const ids = [
    ...(line.categoryId ? [line.categoryId] : []),
    ...mostUsedIds.filter((id) => id !== line.categoryId),
  ]
  return ids
    .map((id) => byId.get(id))
    .filter(
      (category): category is CategoryDto =>
        category !== undefined &&
        category.archivedAt === null &&
        (category.kind === kind || category.id === line.categoryId),
    )
    .slice(0, DISCS_MAX)
}

/** The whole part only: an integer, never a float. */
const wholePart = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/**
 * A foreign capture's amount as typed (#1019 converts it later), signed
 * like the euro amounts: `-12.400` USD → « −12,40 USD ». Display only:
 * never summed.
 */
export function foreignAmount(line: CaptureInboxLineDto): string | null {
  if (line.capturedAmount === null || line.capturedCurrency === null)
    return null
  const [whole, fraction = ''] = line.capturedAmount.replace('-', '').split('.')
  const digits = fraction.replace(/0+$/, '').padEnd(2, '0')
  const sign = line.capturedAmount.startsWith('-') ? '\u2212' : '+'
  return `${sign}${wholePart.format(BigInt(whole))},${digits}\u00a0${line.capturedCurrency}`
}
