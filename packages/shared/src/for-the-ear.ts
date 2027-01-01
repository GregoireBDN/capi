/**
 * Capi's written words turned into words for a voice (#1677): amounts as
 * they are said, months whole, no sign a voice would spell. The web's and the
 * phone app's.
 */

import { eurosInWords } from './amount-in-words'
import { HIDDEN_AMOUNT } from './discreet'

/** What `Intl` puts between thousands and before « € ». */
const GAP = '[\\u00a0\\u202f ]'
const AMOUNT = new RegExp(
  `([+\\u2212-]?)((?:\\d{1,3}(?:${GAP}\\d{3})+|\\d+)(?:,\\d{2})?)${GAP}?€`,
  'g',
)

/** « douze euros cinquante », « trois euros et cinq centimes ». */
function amountAloud(euros: number, cents: number): string {
  const whole = eurosInWords(euros)
  if (cents === 0) return euros === 0 ? 'zéro euro' : whole
  const rest = eurosInWords(cents).replace(/ euros?$/, '')
  const counted = `${rest} centime${cents > 1 ? 's' : ''}`
  if (euros === 0) return counted
  return cents < 10 ? `${whole} et ${counted}` : `${whole} ${rest}`
}

const SAID: readonly (readonly [RegExp, string])[] = [
  [/\bjanv\./g, 'janvier'],
  [/\bfévr\./g, 'février'],
  [/\bavr\./g, 'avril'],
  [/\bjuil\./g, 'juillet'],
  [/\bsept\./g, 'septembre'],
  [/\boct\./g, 'octobre'],
  [/\bnov\./g, 'novembre'],
  [/\bdéc\./g, 'décembre'],
  [/\b1er\b/g, 'premier'],
  // « 84 210 » is one number, not two.
  [/(\d)[\u00a0\u202f](?=\d{3}(?!\d))/g, '$1'],
  [/(\d)–(?=\d)/g, '$1 à '],
  [/\bcts\/km\b/g, 'centimes du kilomètre'],
  [/\bkm\b/g, 'kilomètres'],
  [/\s?%/g, ' pour cent'],
  [/[«»“”]/g, ''],
  [/\s*[·›]\s*/g, ', '],
]

/** `text` as it is said aloud, in French. */
export function forTheEar(text: string): string {
  let said = text
    .replaceAll(HIDDEN_AMOUNT, 'montant masqué')
    .replace(AMOUNT, (_, sign: string, figure: string) => {
      const [euros, cents = '0'] = figure.split(',')
      const amount = amountAloud(
        Number(euros.replace(/\D/g, '')),
        Number(cents),
      )
      if (sign === '') return amount
      return `${sign === '+' ? 'plus' : 'moins'} ${amount}`
    })
  for (const [written, aloud] of SAID) said = said.replace(written, aloud)
  return said
    .replace(/\s+/g, ' ')
    .replace(/ (?=[,.])/g, '')
    .trim()
}
