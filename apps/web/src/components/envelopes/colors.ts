/** What an envelope without a colour is drawn in. */
export const DEFAULT_ENVELOPE_COLOR = 'var(--primary)'

/** « Libre »: muted, pale in a bar. */
export const FREE_COLOR = 'var(--muted-foreground)'

export function envelopeColor(envelope: { color: string | null }): string {
  return envelope.color ?? DEFAULT_ENVELOPE_COLOR
}
