import { applyDecorators } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import {
  IsBoolean,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator'
import { RECEIVABLE_STATES } from '#/common/receivable-state.rules'
import {
  RECEIVABLE_DIRECTIONS,
  TRANSACTION_KINDS,
} from '#/database/schema/domain-enums'
import { DAY_PATTERN } from '#/common/calendar'

/** Same bounds as `paginationSchema` in `@capi/shared`. */
export const TRANSACTIONS_PAGE_LIMIT_DEFAULT = 20
export const TRANSACTIONS_PAGE_LIMIT_MAX = 100
/** Most transactions one bulk update may touch. */
export const BULK_UPDATE_MAX_IDS = 500

export const NOTE_MAX = 2000
export const SEARCH_MAX = 200
/** Present and non-null when sent; may be omitted (PATCH semantics). */
export const NotNullIfPresent = () =>
  ValidateIf((_object: object, value: unknown) => value !== undefined)

/** Query-string booleans: only the literal `true` / `false` are accepted. */
export const QueryBoolean = () =>
  applyDecorators(
    IsOptional(),
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
    IsBoolean(),
  )

/** A `YYYY-MM-DD` calendar date that exists. */
export const CalendarDate = () =>
  applyDecorators(
    IsOptional(),
    Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' }),
    IsISO8601({ strict: true }),
  )

/** A bound on an amount, whole cents; no operation is over a billion euros. */
export const AmountBound = () =>
  applyDecorators(
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(0),
    Max(100_000_000_000),
  )

export const KIND_DOC = {
  enum: TRANSACTION_KINDS,
  enumName: 'TransactionKind',
} as const

export const RECEIVABLE_DIRECTION_DOC = {
  enum: RECEIVABLE_DIRECTIONS,
  enumName: 'ReceivableDirection',
} as const

export const RECEIVABLE_STATE_DOC = {
  enum: RECEIVABLE_STATES,
  enumName: 'ReceivableState',
} as const
