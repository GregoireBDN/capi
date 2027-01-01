import { envelopeShade } from '@capi/shared/envelope-shades'

/** What every envelope is drawn in (#1962): one blue, whatever it holds. */
export const ENVELOPE_COLOR = 'var(--primary)'

/** « Libre »: muted, pale in a bar. */
export const FREE_COLOR = 'var(--muted-foreground)'
/** « Libre » as the gauge over an account's envelopes draws it. */
export const FREE_PALE = `color-mix(in srgb, ${FREE_COLOR} 35%, var(--background))`

/** The blue of the envelope at `index` where several share a bar or gauge. */
export function shadeColor(index: number): string {
  const { share, base } = envelopeShade(index)
  return `color-mix(in srgb, ${ENVELOPE_COLOR} ${share * 100}%, ${base})`
}
