import { envelopeShade } from '@capi/shared/envelope-shades'

/** What an envelope without a colour is drawn in. */
export const DEFAULT_ENVELOPE_COLOR = 'var(--primary)'

/** « Libre »: muted, pale in a bar. */
export const FREE_COLOR = 'var(--muted-foreground)'
/** « Libre » as the gauge over an account's envelopes draws it. */
export const FREE_PALE = `color-mix(in srgb, ${FREE_COLOR} 35%, var(--background))`

export function envelopeColor(envelope: { color: string | null }): string {
  return envelope.color ?? DEFAULT_ENVELOPE_COLOR
}

/** The blue of the envelope at `index` on an account's gauge and its row. */
export function shadeColor(index: number): string {
  const { share, base } = envelopeShade(index)
  return `color-mix(in srgb, var(--primary) ${share * 100}%, ${base})`
}
