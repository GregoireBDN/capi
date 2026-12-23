/** Money stays in integer cents; these are the display edge (fr-FR). */

const THIN = '\u202f'
const NBSP = '\u00a0'

function grouped(euros: number): string {
  return String(euros).replace(/\B(?=(\d{3})+$)/g, THIN)
}

/** Half up, like the web's `Math.round(cents / 100)`. */
export function wholeEuros(cents: number): string {
  const euros = Math.round(cents / 100)
  return `${euros < 0 ? '−' : ''}${grouped(Math.abs(euros))}${NBSP}€`
}

export function signedWholeEuros(cents: number): string {
  return Math.round(cents / 100) > 0
    ? `+${wholeEuros(cents)}`
    : wholeEuros(cents)
}

export function exactEuros(cents: number): string {
  const abs = Math.abs(cents)
  const rest = String(abs % 100).padStart(2, '0')
  return `${cents < 0 ? '−' : ''}${grouped(Math.trunc(abs / 100))},${rest}${NBSP}€`
}

const TYPED = /^(\d*)(?:,(\d{0,2}))?$/
const MAX_CENTS = 100_000_000

/** Cents of an amount as typed (« 12,5 »), never through a float. */
export function typedCents(text: string): number | null {
  const match = TYPED.exec(text)
  if (!match) return null
  const [, euros, cents = ''] = match
  return Number(euros || '0') * 100 + Number(cents.padEnd(2, '0'))
}

/** What the field keeps of `text`; null when it is not an amount. */
export function typedAmount(text: string): string | null {
  const compact = text
    .replace(/\s/g, '')
    .replace('.', ',')
    .replace(/^0+(?=\d)/, '')
  const cents = typedCents(compact)
  return cents === null || cents > MAX_CENTS ? null : compact
}
