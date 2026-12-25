/*
 * How the Crypto page (#295) tones a figure; what it says about its
 * figures and accounts is `@capi/shared/crypto-portfolio`.
 */

/** Tone of a signed figure: the chart delta colours, none at zero. */
export function deltaTone(value: number): string | undefined {
  if (value > 0) return 'text-chart-delta-good'
  if (value < 0) return 'text-chart-delta-bad'
  return undefined
}
