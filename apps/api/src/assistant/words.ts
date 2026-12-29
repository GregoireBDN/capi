import { foldForMatch } from '#/common/fold-for-match'

/** Said around a request, never the request itself. */
const FILLERS = new Set(
  (
    'bonjour dis bon alors hey he merci stp svp vous plait pourriez pouvez ' +
    'pourrais peux tu j aimerais voudrais souhaite souhaiterais serait il ' +
    'possible de d l la le les un une des du en y a est ce que qu c s ca me ' +
    'm je moi se te t'
  ).split(' '),
)

/**
 * The weight of a word, of two words that follow each other, and of a piece
 * of a word (which forgives typos and endings). Chosen by guessing each
 * example phrase from the others, never by looking at the exam.
 */
const WORD = 1
const PAIR = 1
const PIECE = 0.35
const PIECE_SIZES = [3, 4]

type Weights = Map<string, number>

const MONTHS =
  /^(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/
const WEEKDAYS = /^(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)$/

/** « 45 » and « 120 », « mars » and « juin » say the same kind of thing. */
function wordsOf(text: string): string[] {
  return foldForMatch(text)
    .split(' ')
    .map((word) => {
      if (/^\d+$/.test(word)) return '#'
      if (MONTHS.test(word)) return '#mois'
      return WEEKDAYS.test(word) ? '#jour' : word
    })
}

function piecesOf(word: string): string[] {
  const framed = `_${word}_`
  return PIECE_SIZES.flatMap((size) =>
    Array.from({ length: Math.max(0, framed.length - size + 1) }, (_, at) =>
      framed.slice(at, at + size),
    ),
  )
}

/** Each trait of a text with its weight, before how rare it is counts. */
function traitsOf(text: string): Weights {
  const traits: Weights = new Map()
  const add = (trait: string, weight: number) =>
    traits.set(trait, (traits.get(trait) ?? 0) + weight)
  const words = wordsOf(text)
  words.forEach((word, at) => {
    if (at > 0) add(`2:${words[at - 1]} ${word}`, PAIR)
    if (FILLERS.has(word)) return
    add(`1:${word}`, WORD)
    for (const piece of piecesOf(word)) add(`p:${piece}`, PIECE)
  })
  return traits
}

/**
 * How close a text is to each of `texts`, from 0 to 1, by the words they
 * share: the rarer a word among them, the more it counts (TF-IDF, cosine).
 * No model and no memory to speak of: what the assistant uses when its
 * engine is missing (#1669).
 */
export function compareByWords(
  texts: readonly string[],
): (text: string) => number[] {
  const traits = texts.map(traitsOf)
  const seen = new Map<string, number>()
  for (const one of traits)
    for (const trait of one.keys()) seen.set(trait, (seen.get(trait) ?? 0) + 1)

  function weigh(one: Weights): Weights {
    const weighed: Weights = new Map()
    let squares = 0
    for (const [trait, weight] of one) {
      // A word no text has (a shop's name) says nothing about which is close.
      const times = seen.get(trait)
      if (times === undefined) continue
      const rarity = Math.log((texts.length + 1) / (times + 0.5))
      weighed.set(trait, weight * rarity)
      squares += (weight * rarity) ** 2
    }
    const length = Math.sqrt(squares) || 1
    for (const [trait, weight] of weighed) weighed.set(trait, weight / length)
    return weighed
  }

  // By trait: which texts have it. A question reads only its own traits.
  const holders = new Map<string, [at: number, weight: number][]>()
  traits.map(weigh).forEach((one, at) => {
    for (const [trait, weight] of one) {
      const list = holders.get(trait)
      if (list) list.push([at, weight])
      else holders.set(trait, [[at, weight]])
    }
  })

  return (text) => {
    const closeness = new Array<number>(texts.length).fill(0)
    for (const [trait, weight] of weigh(traitsOf(text)))
      for (const [at, other] of holders.get(trait) ?? [])
        closeness[at] += weight * other
    return closeness
  }
}
