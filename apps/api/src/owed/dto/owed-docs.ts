import { Max, Min, IsInt } from 'class-validator'
import { RECEIVABLE_DIRECTIONS } from '#/database/schema/domain-enums'
import { DAY_PATTERN } from '#/common/calendar'

/**
 * The owed DTOs' limits and shared OpenAPI docs (#973: split out of
 * `owed.dto.ts`).
 */
/** Highest amount owed on one item: 1 000 000 €. */
export const OWED_AMOUNT_MAX_CENTS = 100_000_000
export const OWED_NOTE_MAX = 500
/** Most people one expense is shared with. */
export const SHARES_MAX = 20
/** Most items one repayment is linked to. */
export const LINKS_MAX = 50
/** Most bank-label words of a contact. */
export const MATCH_LABELS_MAX = 10
export const MATCH_LABEL_MAX = 60

export const RECEIVABLE_STATES = ['open', 'repaid', 'forgiven'] as const
/** « à rembourser », « remboursé », « abandonné »: computed, never stored. */
export type ReceivableState = (typeof RECEIVABLE_STATES)[number]

export const DIRECTION_DOC = {
  enum: RECEIVABLE_DIRECTIONS,
  enumName: 'ReceivableDirection',
  description:
    '`owed_to_me`: the owner advanced the money; `i_owe`: the contact paid for the owner.',
} as const
export const STATE_DOC = {
  enum: RECEIVABLE_STATES,
  enumName: 'ReceivableState',
  description:
    'Computed: `open` (« à rembourser », something left to claim), `repaid` (« remboursé », nothing left, nothing let go), `forgiven` (« abandonné », nothing left, some let go).',
} as const
export const DATE_DOC = {
  type: String,
  format: 'date',
  example: '2026-11-13',
} as const
export const CENTS = (description: string) =>
  ({ type: 'integer', description }) as const

/** Trims; an empty text is no text (null). */
export const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}
export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value

/** A `YYYY-MM-DD` calendar date (IsISO8601 checks it exists). */
export const ISO_DATE = DAY_PATTERN

export const Cents = () =>
  [IsInt(), Min(1), Max(OWED_AMOUNT_MAX_CENTS)] as PropertyDecorator[]

export function apply(...decorators: PropertyDecorator[]): PropertyDecorator {
  return (target, key) => {
    for (const decorator of decorators) decorator(target, key)
  }
}
