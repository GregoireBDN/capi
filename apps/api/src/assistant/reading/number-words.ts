const UNITS = (
  'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize ' +
  'quatorze quinze seize'
).split(' ')
const TENS: Readonly<Record<string, number>> = {
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
}

/** What a word adds, `null` when it is no number. */
function valueOf(word: string): number | null {
  if (word === 'une') return 1
  const unit = UNITS.indexOf(word)
  if (unit >= 0) return unit
  return TENS[word.replace(/^vingts$/, 'vingt')] ?? null
}

/** One more word of a number under a thousand; `null` when it is none. */
function grow(current: number, word: string): number | null {
  if (word === 'cent' || word === 'cents')
    return current === 0 ? 100 : current * 100
  // « quatre-vingt »: four twenties, not twenty-four.
  if (/^vingts?$/.test(word) && current % 100 === 4) return current + 76
  const value = valueOf(word)
  return value === null ? null : current + value
}

/**
 * Where the number that ends `words` starts (« deux cent cinquante »), the
 * way dictation writes it, folded and without hyphens; their length when the
 * last word is no number.
 */
export function numberStart(words: readonly string[]): number {
  let from = words.length
  const isPart = (word: string) =>
    word === 'mille' || word === 'et' || grow(0, word) !== null
  while (from > 0 && isPart(words[from - 1])) from -= 1
  // « et deux euros »: « et » only joins two parts of a number.
  while (words[from] === 'et') from += 1
  return from
}

/** « vingt et cinquante », after « entre »: two numbers, the smaller first. */
export function readTwoNumbers(
  words: readonly string[],
): readonly [number, number] | null {
  for (let at = words.length - 1; at > 0; at -= 1) {
    if (words[at] !== 'et') continue
    const from = readNumber(words.slice(0, at))
    const to = readNumber(words.slice(at + 1))
    if (from !== null && to !== null && from < to) return [from, to]
  }
  return null
}

/** The whole of `words` as one number, or `null`. */
export function readNumber(words: readonly string[]): number | null {
  if (words.length === 0) return null
  let thousands = 0
  let current = 0
  for (const word of words) {
    if (word === 'et') continue
    if (word === 'mille') {
      thousands += Math.max(1, current) * 1000
      current = 0
      continue
    }
    const next = grow(current, word)
    if (next === null) return null
    current = next
  }
  return thousands + current
}
