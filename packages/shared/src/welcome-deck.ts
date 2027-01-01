/**
 * « On garde quoi ? » of the welcome, one card at a time (#1910, the owner,
 * 2027-01-01: « un mini stepper où tu choisis oui, non […] un peu comme sur
 * Tinder », ten ticks said nothing of what each part brings): a picture of
 * what it gives (`welcome-pictures.ts`), a question, one sentence.
 */

import type { ModuleId } from './modules'
import { plural } from './plural'
import { offeredNeeds } from './welcome'
import type { PictureName } from './welcome-pictures'
import type { WelcomeSummary } from './welcome'

export interface DeckCard {
  /** The module asked, and its picture's name (`welcomePicture`). */
  id: PictureName
  question: string
  say: string
}

type Drawn = Omit<DeckCard, 'id'>

const CARDS: Record<PictureName, Drawn> = {
  subscriptions: {
    question: 'Voir tes abonnements ?',
    say: 'Tout ce qui part chaque mois, au même endroit.',
  },
  forecast: {
    question: 'Prévoir ta fin de mois ?',
    say: 'Ce qu’il te restera une fois tout payé.',
  },
  'shared-expenses': {
    question: 'Partager des dépenses ?',
    say: 'Qui te doit quoi, après un resto ou des vacances.',
  },
  envelopes: {
    question: 'Mettre de côté ?',
    say: 'De l’argent gardé pour un projet.',
  },
  investments: {
    question: 'Suivre tes placements ?',
    say: 'PEA, assurance vie, crypto : ce qu’ils valent.',
  },
  documents: {
    question: 'Ranger tes papiers ?',
    say: 'Fiches de paie et contrats, à l’abri.',
  },
  salary: {
    question: 'Comprendre ta paie ?',
    say: 'Où part ton salaire, du brut au net.',
  },
  'month-close': {
    question: 'Faire le point chaque mois ?',
    say: 'Un petit bilan quand le mois est fini.',
  },
  'year-review': {
    question: 'Revoir ton année ?',
    say: 'Tes douze mois en un coup d’œil.',
  },
}

/** The same card while PEA and crypto are closed (`EARLY_MODULES`). */
const INVESTMENTS_SOON = 'Ton assurance vie. Bientôt : PEA et crypto.'

const hasCard = (id: ModuleId): id is PictureName => id in CARDS

/** Kept without a card once on: an assistant has its own screen after. */
const UNASKED_ONCE_ON: readonly ModuleId[] = ['investments', 'assistant']

/**
 * The cards, what Capi found first, then the welcome's order. Placements is
 * not asked of someone who already has one (`invested`), nor the assistant of
 * anyone (« Demande à ton IA », `welcome-assistant.ts`). What is closed to the
 * account is said to come.
 */
export function deckCards(
  summary: WelcomeSummary | undefined,
  invested: boolean,
  isClosed: (id: ModuleId) => boolean = () => false,
): DeckCard[] {
  return offeredNeeds(summary?.suggested ?? []).flatMap((id) => {
    if (!hasCard(id) || (id === 'investments' && invested)) return []
    const card = CARDS[id]
    const soon = id === 'investments' && isClosed('pea')
    const say = soon
      ? INVESTMENTS_SOON
      : id === 'subscriptions'
        ? foundSay(summary)
        : null
    return [{ id, ...card, say: say ?? card.say }]
  })
}

/** « Capi en a trouvé 6 dans ton relevé. » */
function foundSay(summary: WelcomeSummary | undefined): string | null {
  const count = summary?.recurring?.count ?? 0
  return summary?.suggested.includes('subscriptions') && count > 0
    ? `Capi en a trouvé ${count} dans ton relevé.`
    : null
}

/** What was answered, card by card; one taken back keeps its answer. */
export type DeckAnswers = Readonly<Partial<Record<ModuleId, boolean>>>

/**
 * What is kept once every card is answered: the cards said « Oui », and
 * what was on and not asked (Placements, once one is there; an assistant
 * linked before coming back here).
 */
export function deckKept(
  cards: readonly DeckCard[],
  answers: DeckAnswers,
  on: (id: ModuleId) => boolean,
): Set<ModuleId> {
  const kept = new Set<ModuleId>(
    cards.filter(({ id }) => answers[id]).map((card) => card.id),
  )
  for (const id of UNASKED_ONCE_ON) {
    if (on(id) && !cards.some((card) => card.id === id)) kept.add(id)
  }
  return kept
}

/**
 * The answers of someone who chose before and comes back (from « Tu as », or
 * from the bank's pages, which the welcome does not outlive): what is on,
 * then what was answered here.
 */
export const deckChosen = (
  cards: readonly DeckCard[],
  answers: DeckAnswers,
  on: (id: ModuleId) => boolean,
): DeckAnswers => ({
  ...Object.fromEntries(cards.map(({ id }) => [id, on(id)])),
  ...answers,
})

/** The first card without an answer; past the last one, the list of all. */
export function deckStart(
  cards: readonly DeckCard[],
  answers: DeckAnswers,
): number {
  const next = cards.findIndex(({ id }) => answers[id] === undefined)
  return next === -1 ? cards.length : next
}

/** The recap's title: « Tu gardes 5 choses ». */
export const deckTitle = (kept: number): string =>
  kept === 0 ? 'On fait simple' : `Tu gardes ${plural(kept, 'chose')}`

/** A card's line in the recap: its question, without the mark. */
export const deckLine = (card: DeckCard): string =>
  card.question.replace(/\s*\?$/u, '')

/** How far a card is pulled, in points, for the swipe to be an answer. */
export const DECK_SWIPE = 90
