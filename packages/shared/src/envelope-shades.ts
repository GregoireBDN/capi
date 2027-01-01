/**
 * Envelopes are all blue (the owner's « Toutes en bleu », 2027-01-01): side
 * by side, on an account's gauge and its rows, each takes the next shade of
 * the app's blue, night, the blue itself, light, then again. The web mixes
 * them in CSS, the phone in code, from the same shares.
 */
export interface EnvelopeShade {
  /** How much of the blue is kept. */
  share: number
  /** What the rest is. */
  base: 'black' | 'white'
}

const SHADES: readonly EnvelopeShade[] = [
  { share: 0.55, base: 'black' },
  { share: 1, base: 'black' },
  { share: 0.66, base: 'white' },
]

/** The shade of the envelope at `index` in its list. */
export const envelopeShade = (index: number): EnvelopeShade =>
  SHADES[index % SHADES.length]
