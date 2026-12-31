import { formatBasisPoints } from './envelopes'
import { formatBudgetAmount, formatWholeEuros } from './money'

/**
 * The thick bar under a money panel's big figure (#1691, the owner's « Une
 * barre »): it says in a few words what a subtitle used to, and moves with
 * the figure. The web and the phone draw it, the words are here. Amounts are
 * integer cents.
 */
export interface FigureBar {
  /** How much of it is filled, 0 to 1. */
  share: number
  /** In the fill, or beside it: « 56 € payés ». */
  said: string
  /** At its end: « reste 24 € ». */
  rest: string
  /** Past the figure: amber, never red. */
  over: boolean
  /**
   * What is still to come, 0 to 1, drawn pale right after the fill (a row's
   * subscriptions not charged yet).
   */
  coming?: number
}

const shareOf = (part: number, whole: number) =>
  whole > 0 ? Math.min(Math.max(part, 0) / whole, 1) : part > 0 ? 1 : 0

/** What a plan is about: spent on a budget, received for an income. */
const DONE = {
  expense: {
    none: 'Rien de payé',
    said: 'payés',
    left: 'reste',
    past: 'de trop',
  },
  income: {
    none: 'Rien de reçu',
    said: 'reçus',
    left: 'encore',
    past: 'de plus',
  },
} as const

/** What the bar of a plan measures, for readers. */
export const PLAN_BAR = {
  expense: 'Déjà payé',
  income: 'Déjà reçu',
} as const

/** Reached to the cent, there is nothing more to say. */
function restOf(
  leftCents: number,
  words: { left: string; past: string },
): string {
  if (leftCents === 0) return ''
  const amount = formatWholeEuros(Math.abs(leftCents))
  return leftCents > 0 ? `${words.left} ${amount}` : `${amount} ${words.past}`
}

/** A target being set, against what the month already holds. */
export function planBar(
  kind: keyof typeof DONE,
  targetCents: number,
  doneCents: number,
): FigureBar {
  const words = DONE[kind]
  const done = Math.max(doneCents, 0)
  const said =
    done === 0 ? words.none : `${formatWholeEuros(done)} ${words.said}`
  // Nothing typed yet: there is nothing to be past, nor to be left.
  if (targetCents <= 0) return { share: 0, said, rest: '', over: false }
  const over = done > targetCents
  return {
    share: shareOf(done, targetCents),
    said,
    rest: restOf(targetCents - done, words),
    // An income above what was planned is no warning.
    over: over && kind === 'expense',
  }
}

/**
 * The bar of a row (#1814, the owner's « Barre avec les montants »): what is
 * paid or received in the fill, what is left at its end, as amounts alone
 * (the word « reste » is never shown on a budget). Over its target it is
 * full and says what was paid; the row's pill says by how much.
 */
export function rowBar({
  doneCents,
  targetCents,
  leftCents = targetCents - doneCents,
  toComeCents = 0,
  over = false,
  format = formatWholeEuros,
}: {
  doneCents: number
  targetCents: number
  /** When it is not the target less what is done (envelopes paid a part). */
  leftCents?: number
  toComeCents?: number
  over?: boolean
  format?: (cents: number) => string
}): FigureBar {
  const done = Math.max(doneCents, 0)
  const said = format(done)
  if (over) return { share: 1, said, rest: '', over: true }
  const share = shareOf(done, targetCents)
  return {
    share,
    said,
    rest: leftCents > 0 ? format(leftCents) : '',
    over: false,
    coming: Math.min(shareOf(toComeCents, targetCents), 1 - share),
  }
}

/** A shared line's bar: who paid what, then what is left for both. */
export interface DuoBar {
  /** One slice per member who paid, in the member's colour. */
  parts: { key: 'me' | 'partner'; size: number; text: string }[]
  /** At its end: what is left, '' once reached or over. */
  rest: string
  /** The width left, on the scale of the parts' sizes. */
  restSize: number
}

/**
 * The bar of a line two people pay (#1814, the owner, 2026-12-30: the same
 * form as an own budget, so the legend under it goes): « Toi 416 € » then
 * « Alex 381 € » in their colours, what is left at its end. Over its target
 * the two fill it whole; the row's pill says by how much.
 */
export function duoBar({
  meCents,
  partnerCents,
  targetCents,
  me,
  partner,
}: {
  meCents: number
  partnerCents: number
  targetCents: number
  /** « Toi ». */
  me: string
  partner: string
}): DuoBar {
  const paid = { me: Math.max(meCents, 0), partner: Math.max(partnerCents, 0) }
  const names = { me, partner }
  const left = targetCents - paid.me - paid.partner
  return {
    parts: (['me', 'partner'] as const)
      .filter((key) => paid[key] > 0)
      .map((key) => ({
        key,
        size: paid[key],
        text: `${names[key]} ${formatWholeEuros(paid[key])}`,
      })),
    rest: left > 0 ? formatWholeEuros(left) : '',
    restSize: Math.max(left, 0),
  }
}

/** « Choisir quoi réduire »: found so far among all that is missing. */
export function cutBar(missingCents: number, leftCents: number): FigureBar {
  const found = missingCents - leftCents
  return {
    share: shareOf(found, missingCents),
    said: `${formatBudgetAmount(found)} trouvés`,
    rest: leftCents > 0 ? `encore ${formatBudgetAmount(leftCents)}` : '',
    over: false,
  }
}

/** « Clé de répartition »: all the shares together, then what stays free. */
export function keyBar(freeBasisPoints: number): FigureBar {
  const placed = 10_000 - freeBasisPoints
  return {
    share: shareOf(placed, 10_000),
    said: `${formatBasisPoints(placed)} répartis`,
    rest:
      freeBasisPoints > 0 ? `libre ${formatBasisPoints(freeBasisPoints)}` : '',
    over: false,
  }
}

/** One slice of a whole: a person's part of a shared bill. */
export interface FigureSlice {
  /** Its width among the others. */
  size: number
  /** « Toi 30 € », « 30 € »; '' when it has no room. */
  text: string
  mine: boolean
  /** Still to come: the slice's colour gone pale. */
  pale?: boolean
  /** What I owe, in the bar's second colour. */
  owe?: boolean
}

/** The margin beside what is planned, each saying what it is. */
export function marginSlices(
  plannedCents: number,
  marginCents: number,
): FigureSlice[] {
  return [
    {
      size: plannedCents,
      text: `${formatWholeEuros(plannedCents)} prévus`,
      mine: false,
    },
    {
      size: marginCents,
      text: `${formatWholeEuros(marginCents)} de marge`,
      mine: true,
    },
  ].filter((slice) => slice.size > 0)
}

/** Past it a slice is too thin for its amount. */
const AMOUNTS_UP_TO = 4

/**
 * The bill cut into as many slices as people, mine first, the payer's next;
 * or, my part typed (`people` null), mine and the rest.
 */
export function billSlices({
  billCents,
  mineCents,
  people,
  me,
  payer,
}: {
  billCents: number
  mineCents: number
  people: number | null
  /** « Toi », « Vous ». */
  me: string
  payer: string
}): FigureSlice[] {
  const rest = Math.max(billCents - mineCents, 0)
  const mine = (size: number, text: string) => ({ size, text, mine: true })
  if (people === null)
    return [
      mine(Math.max(mineCents, 0), me),
      {
        size: rest,
        text: rest > 0 ? formatBudgetAmount(rest) : '',
        mine: false,
      },
    ].filter((slice) => slice.size > 0)
  const amount = formatBudgetAmount(mineCents)
  const alone = people === 2
  return Array.from({ length: people }, (_, index) => {
    if (index === 0) return mine(1, people <= 3 ? `${me} ${amount}` : me)
    const text = alone ? `${payer} ${formatBudgetAmount(rest)}` : amount
    return { size: 1, text: people > AMOUNTS_UP_TO ? '' : text, mine: false }
  })
}
