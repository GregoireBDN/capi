import { BadRequestException } from '@nestjs/common'
import { parseAmountToCents } from '#/imports'

/** Highest captured payment: 1 000 000 € (the same cap as a manual entry). */
export const CAPTURE_AMOUNT_MAX_CENTS = 100_000_000

/** What a captured amount becomes on its transaction row. */
export interface CapturedAmount {
  /** Signed cents: negative = paid, positive = money back; 0 when foreign. */
  amountCents: number
  /** A foreign amount as typed, signed like `amountCents` (`-12.40`). */
  capturedAmount: string | null
  capturedCurrency: string | null
}

/**
 * Reads a captured amount (`12,40`, `12.40`, `1 234,56`, `-8`) straight to
 * cents, never through a float. The amount is what was paid, so it is money
 * out; a leading `-` is money back. Another currency than euros is kept as
 * typed and the row holds 0 € until the owner confirms it (#1019 will match
 * it with the statement). The error never echoes the amount.
 */
export function readCapturedAmount(
  text: string,
  currency: string | undefined,
): CapturedAmount {
  let cents: number
  try {
    cents = parseAmountToCents(text, null)
  } catch {
    throw new BadRequestException('Invalid amount')
  }
  if (cents === 0 || Math.abs(cents) > CAPTURE_AMOUNT_MAX_CENTS) {
    throw new BadRequestException('Invalid amount')
  }
  const signed = -cents
  const code = currency ?? 'EUR'
  if (code === 'EUR') {
    return { amountCents: signed, capturedAmount: null, capturedCurrency: null }
  }
  return {
    amountCents: 0,
    capturedAmount: centsToDecimal(signed),
    capturedCurrency: code,
  }
}

/** `-1240` → `-12.40`, exactly. */
function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}
