import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsInt, Max, Min, ValidateIf } from 'class-validator'
import { RULE_MATCH_TYPES } from '#/database/schema/domain-enums'

export const LABEL_PATTERN_MAX = 255
export const MERCHANT_MAX = 255
export const RAW_LABEL_MAX = 1000

/** Changed transactions listed by a rule preview. */
export const PREVIEW_SAMPLE_SIZE = 20

/** Match counts look this many months back (#299). */
export const MATCH_WINDOW_MONTHS = 12

export const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )

/** Present and non-null when sent; may be omitted (PATCH semantics). */
export const NotNullIfPresent = () =>
  ValidateIf((_object: object, value: unknown) => value !== undefined)

/** Integer cents within the safe integer range. */
export const CentsValidators = () =>
  applyDecorators(
    IsInt(),
    Min(Number.MIN_SAFE_INTEGER),
    Max(Number.MAX_SAFE_INTEGER),
  )

export const MATCH_TYPE_DOC = {
  enum: RULE_MATCH_TYPES,
  enumName: 'RuleMatchType',
  description:
    '`contains`: case-, accent- and punctuation-insensitive substring of the raw label or merchant. `regex`: case-insensitive regular expression tested against the raw label and merchant.',
} as const

export const PRIORITY_DOC =
  'Explicit precedence (#299): rules with a higher priority are evaluated before the computed « most specific first » order. Default 0.'

export const PRIORITY_MIN = -1000
export const PRIORITY_MAX = 1000

export const COUNTERPART_DOC =
  'Destination account of the transfers the rule files (#296), set as their counterpart when they have none. Only on a rule whose outcome is a `transfer`.'
