import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsInt, Max, Min } from 'class-validator'

export const ENVELOPE_NAME_MAX = 100
export const ENVELOPE_ICON_MAX = 40
export const ENVELOPE_NOTE_MAX = 500
/** Highest amount set aside or moved at once: 10 000 000 €. */
export const ENVELOPE_AMOUNT_MAX_CENTS = 1_000_000_000
export const ENVELOPE_CATEGORIES_MAX = 20
export const ENVELOPE_START_MAX = 20
export const SPLIT_KEY_MAX = 50
/** 10 000 basis points = 100 %. */
export const BASIS_POINTS_FULL = 10_000
/** Month ends in an envelope's « Évolution ». */
export const ENVELOPE_HISTORY_MONTHS = 12
/** Lines of an envelope's estimate (#940). */
export const ESTIMATE_LINES_MAX = 30
export const ESTIMATE_LABEL_MAX = 60
/** Latest movements in an envelope's detail. */
export const ENVELOPE_MOVEMENTS_LIMIT = 200

export const Amount = (minimum: number) =>
  applyDecorators(IsInt(), Min(minimum), Max(ENVELOPE_AMOUNT_MAX_CENTS))

export const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )

/** Trims; an empty text is no text (null). */
export const trimToNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  })

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
export const ICON = /^[a-z0-9-]+$/

