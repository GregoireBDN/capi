import { typedAmount } from '@capi/shared/amounts'

/**
 * What the amount field keeps of `text`, without the zeros typed before a
 * figure (« 05 » is « 5 »); null when it is not an amount.
 */
export function typedText(text: string, maxCents?: number): string | null {
  return typedAmount(text, maxCents)?.replace(/^0+(?=\d)/, '') ?? null
}
