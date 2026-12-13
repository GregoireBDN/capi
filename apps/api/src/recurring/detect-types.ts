import type {
  RecurringAmountType,
  RecurringCadence,
  RecurringDirection,
  TransactionKind,
} from '#/database/schema/domain-enums'

/** The transaction fields the detector reads. */
export interface RecurringTransaction {
  id: string
  accountId: string
  bookingDate: string
  /** Signed cents (negative = money out). */
  amountCents: number
  rawLabel: string
  merchant: string | null
  kind: TransactionKind
  categoryId: string | null
  isOneOff: boolean
  /**
   * The merchant key of the subscription an expected charge stands for
   * (#661): the charge joins that series whatever its label. Absent (or
   * null) on other rows.
   */
  expectedMerchantKey?: string | null
}

export interface Occurrence {
  transactionId: string
  date: string
  /** Positive cents. */
  amountCents: number
  /** Stored merchant, or the one derived from the label. */
  merchant: string | null
  categoryId: string | null
}

export interface TransactionGroup {
  key: string
  accountId: string
  merchantKey: string
  direction: RecurringDirection
  /** Oldest first. */
  occurrences: Occurrence[]
}

export interface SeriesStats {
  cadence: RecurringCadence
  /** The occurrences of the series, oldest first. */
  occurrences: Occurrence[]
  firstDate: string
  lastDate: string
  nextExpectedDate: string
  active: boolean
  amountType: RecurringAmountType
  /** Current price (fixed) or median of the recent amounts (variable). */
  typicalAmountCents: number
  latestAmountCents: number
  minAmountCents: number
  maxAmountCents: number
  /** Price before the latest change (fixed amounts only). */
  previousAmountCents: number | null
  /** Current price − previous price, null without a change. */
  priceChangeCents: number | null
  /** First occurrence at the current price. */
  priceChangedOn: string | null
  missedCount: number
  /** Median absolute deviation / median of the amounts. */
  amountSpread: number
  regularity: number
  amountStability: number
  recency: number
  /** regularity × amount stability × recency, in [0, 1], two decimals. */
  confidence: number
}

export interface DetectedSeries extends SeriesStats {
  key: string
  accountId: string
  merchantKey: string
  direction: RecurringDirection
  displayName: string
  /** Most frequent category of the occurrences. */
  categoryId: string | null
}
