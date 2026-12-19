import { Transform } from 'class-transformer'
import {
  RECURRING_AMOUNT_TYPES,
  RECURRING_CADENCES,
  RECURRING_DIRECTIONS,
  RECURRING_STATUSES,
} from '#/database/schema/domain-enums'
import { PREPAID_TERM_MAX_MONTHS, PREPAID_TERM_MIN_MONTHS } from '../prepaid'
import { SUBSCRIPTION_KINDS } from '../item-kind'

export const RECURRING_NAME_MAX = 255
export const RECURRING_NOTES_MAX = 1000
/** Latest occurrences returned with each item. */
export const RECURRING_OCCURRENCES_SHOWN = 6
/** Most runs of equal amounts returned with each item (#279). */
export const RECURRING_AMOUNT_RUNS_SHOWN = 4
/** Most items `POST /recurring/confirm` accepts at once. */
export const RECURRING_CONFIRM_MAX_IDS = 200

export const CADENCE_DOC = {
  enum: RECURRING_CADENCES,
  enumName: 'RecurringCadence',
} as const
export const DIRECTION_DOC = {
  enum: RECURRING_DIRECTIONS,
  enumName: 'RecurringDirection',
  description: '`debit` = money out, `credit` = money in.',
} as const
export const AMOUNT_TYPE_DOC = {
  enum: RECURRING_AMOUNT_TYPES,
  enumName: 'RecurringAmountType',
  description:
    '`fixed`: same price every time (±1 % or ±1 €), possibly after a price change; `variable` otherwise.',
} as const
export const STATUS_DOC = {
  enum: RECURRING_STATUSES,
  enumName: 'RecurringStatus',
} as const
export const TERM_DOC = {
  type: 'integer',
  minimum: PREPAID_TERM_MIN_MONTHS,
  maximum: PREPAID_TERM_MAX_MONTHS,
  example: 24,
} as const
export const DATE_DOC = {
  type: String,
  format: 'date',
  example: '2026-11-06',
} as const

/** Trims a string; an empty one becomes null. */
export const TrimToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )

/** What a subscription is (#1226), the owner's; null is automatic. */
export const SUBSCRIPTION_KIND_DOC = {
  enum: [...SUBSCRIPTION_KINDS, null],
  nullable: true,
  example: 'music',
  description:
    'What a subscription is (#1226), Abonnements groups by it; null is automatic (guessed from the name, else « Autre »).',
} as const

/** An item's mark (#1217), the owner's; null is automatic. */
export const ICON_DOC = {
  type: String,
  nullable: true,
  example: 'brand:netflix',
  description:
    "The owner's mark (#1217): `brand:<slug>` (a logo of the app), `icon:<category icon>` or `monogram`; null is automatic (the logo matched from the name, else the initial).",
} as const
