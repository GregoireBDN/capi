/**
 * An account beside its new source (#1526), kept in the pending preview:
 * holds labels and amounts, never log it.
 */

export const CAPI_ONLY_ORIGINS = ['imported', 'typed', 'captured'] as const
export type CapiOnlyOrigin = (typeof CAPI_ONLY_ORIGINS)[number]

/** A month both sides cover, counted in operations. */
export interface ComparedMonth {
  /** `YYYY-MM` */
  month: string
  both: number
  /** To be added by the import. */
  onlyInSource: number
  /** Kept as they are. */
  onlyInCapi: number
  /**
   * The known balance less what the account will add up to once confirmed:
   * 0 when they agree, null when no balance is known.
   */
  balanceGapCents: number | null
}

/** An operation the source does not have: kept, listed to check. */
export interface OnlyInCapi {
  id: string
  bookingDate: string
  amountCents: number
  label: string
  origin: CapiOnlyOrigin
  /** Captured in another currency: the amount as typed (`-18.990`). */
  foreign: { amount: string; currency: string } | null
}

export interface SourceComparison {
  /** Newest first. */
  months: ComparedMonth[]
  /** Newest first. */
  onlyInCapi: OnlyInCapi[]
}
