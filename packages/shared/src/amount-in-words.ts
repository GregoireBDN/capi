const UNITS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
]
const TENS = [
  '',
  '',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
]

/** 0–99, the French way (« soixante et onze », « quatre-vingts »). */
function belowHundred(n: number): string {
  if (n < 20) return UNITS[n]
  const ten = Math.floor(n / 10)
  // 70s and 90s count on from 60 and 80 (« soixante-douze »).
  const rest = ten === 7 || ten === 9 ? (n % 10) + 10 : n % 10
  if (rest === 0) return ten === 8 ? 'quatre-vingts' : TENS[ten]
  if ((rest === 1 || rest === 11) && ten !== 8 && ten !== 9)
    return `${TENS[ten]} et ${UNITS[rest]}`
  return `${TENS[ten]}-${UNITS[rest]}`
}

/** 0–999; `last` when nothing follows (« deux cents », not « deux cent mille »). */
function belowThousand(n: number, last: boolean): string {
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const head =
    hundreds === 0
      ? ''
      : hundreds === 1
        ? 'cent'
        : `${UNITS[hundreds]} cent${rest === 0 && last ? 's' : ''}`
  if (rest === 0) return head
  const tail = belowHundred(rest)
  // « quatre-vingt mille »: the s goes when a multiplier follows.
  const word = !last && tail === 'quatre-vingts' ? 'quatre-vingt' : tail
  return head ? `${head} ${word}` : word
}

/**
 * Whole euros written out, as on a cheque (#1095, « C · Bleu Capi »):
 * 2985 → « deux mille neuf cent quatre-vingt-cinq euros ». Traditional
 * spelling, up to the billions; a negative amount says « moins ».
 */
export function eurosInWords(euros: number): string {
  const n = Math.abs(Math.trunc(euros))
  const words: string[] = []
  const millions = Math.floor(n / 1_000_000)
  const thousands = Math.floor((n % 1_000_000) / 1000)
  const units = n % 1000
  if (millions > 0)
    words.push(
      `${belowThousand(millions, true)} million${millions > 1 ? 's' : ''}`,
    )
  if (thousands > 0)
    words.push(
      thousands === 1 ? 'mille' : `${belowThousand(thousands, false)} mille`,
    )
  if (units > 0 || n === 0) words.push(belowThousand(units, true) || 'zéro')
  const unit =
    millions > 0 && thousands === 0 && units === 0 ? "d'euros" : 'euros'
  const amount = `${words.join(' ')} ${n === 1 ? 'euro' : unit}`
  return euros < 0 ? `moins ${amount}` : amount
}
