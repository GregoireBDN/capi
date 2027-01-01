/**
 * The sleeping piggy bank of a month without any operation (#1903, the
 * owner's « cochon endormi », 2027-01-01): its shapes once, drawn by the web
 * and the phone in their own SVG, each in the app's blue.
 */

/** What a shape is painted in: the screen gives each its colour. */
export type PigTone =
  /** The app's blue. */
  | 'body'
  /** The ear, the feet and the nostrils: the blue gone firmer. */
  | 'firm'
  /** The snout: the blue gone pale. */
  | 'pale'
  /** The shadow it lies on: paler still. */
  | 'floor'
  /** The closed eye and the shine, over the blue. */
  | 'ink'

export interface PigShape {
  d: string
  /** Filled, or drawn as a line this wide. */
  line?: number
  tone: PigTone
  opacity?: number
}

/** The box the shapes are in, and the shapes from back to front. */
export const SLEEPING_PIG: {
  width: number
  height: number
  shapes: readonly PigShape[]
} = {
  width: 200,
  height: 150,
  shapes: [
    // The shadow, the tail, the feet.
    { d: 'M18 139a78 7 0 1 0 156 0a78 7 0 1 0-156 0Z', tone: 'floor' },
    { d: 'M22 74c-10-2-14-12-7-18 5-4 11 0 9 5', line: 6, tone: 'body' },
    {
      d: 'M55 108h3a9 9 0 0 1 9 9v12a9 9 0 0 1-9 9h-3a9 9 0 0 1-9-9v-12a9 9 0 0 1 9-9Z',
      tone: 'firm',
    },
    {
      d: 'M121 108h3a9 9 0 0 1 9 9v12a9 9 0 0 1-9 9h-3a9 9 0 0 1-9-9v-12a9 9 0 0 1 9-9Z',
      tone: 'firm',
    },
    // The body, the ear, the snout.
    {
      d: 'M20 84c0-32 30-52 70-52 42 0 70 22 70 54 0 30-28 46-70 46S20 114 20 84Z',
      tone: 'body',
    },
    { d: 'M104 38c2-15 14-23 29-22 1 13-3 23-12 30Z', tone: 'firm' },
    {
      d: 'M158 72h2a15 15 0 0 1 15 15v8a15 15 0 0 1-15 15h-2a15 15 0 0 1-15-15v-8a15 15 0 0 1 15-15Z',
      tone: 'pale',
    },
    { d: 'M151.6 91a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0Z', tone: 'firm' },
    { d: 'M161.6 91a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0Z', tone: 'firm' },
    // The closed eye, the shine.
    { d: 'M115 76c4 6 12 6 16 0', line: 5, tone: 'ink' },
    { d: 'M58 50c9-6 20-8 31-8', line: 6, tone: 'ink', opacity: 0.55 },
    // Two z.
    {
      d: 'M160 46h13l-13 15h13M181 18h10l-10 12h10',
      line: 5,
      tone: 'body',
    },
  ],
}
