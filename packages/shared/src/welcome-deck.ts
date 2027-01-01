/**
 * « On garde quoi ? » of the welcome, one card at a time (#1910, the owner,
 * 2027-01-01: « un mini stepper où tu choisis oui, non […] un peu comme sur
 * Tinder », ten ticks said nothing of what each part brings): a picture of
 * what it gives, a question, one sentence. The figures are made up, the
 * same for everyone.
 */

import type { ModuleId } from './modules'
import { plural } from './plural'
import { offeredNeeds } from './welcome'
import type { WelcomeSummary } from './welcome'

export type DeckIcon =
  | 'music'
  | 'sport'
  | 'tv'
  | 'person'
  | 'plane'
  | 'car'
  | 'receipt'
  | 'wallet'
  | 'file'
  | 'check'

/** One part of a card's picture, drawn from top to bottom. */
export type DeckPart =
  | { kind: 'figure'; label: string; cents: number }
  | { kind: 'row'; icon: DeckIcon; label: string; cents?: number }
  /** A bar filled to `share` (0 to 1). */
  | { kind: 'bar'; share: number }
  /** A value going up. */
  | { kind: 'curve' }
  /** The months of a year, each a share of the highest. */
  | { kind: 'months'; label: string; shares: readonly number[] }
  | { kind: 'question' | 'answer'; text: string }

export interface DeckCard {
  id: ModuleId
  question: string
  say: string
  picture: readonly DeckPart[]
}

type Drawn = Omit<DeckCard, 'id'>

const CARDS: Partial<Record<ModuleId, Drawn>> = {
  subscriptions: {
    question: 'Voir tes abonnements ?',
    say: 'Tout ce qui part chaque mois, au même endroit.',
    picture: [
      { kind: 'figure', label: 'Chaque mois', cents: 5_400 },
      { kind: 'row', icon: 'music', label: 'Musique', cents: 1_100 },
      { kind: 'row', icon: 'sport', label: 'Sport', cents: 3_000 },
      { kind: 'row', icon: 'tv', label: 'Séries', cents: 1_300 },
    ],
  },
  forecast: {
    question: 'Prévoir ta fin de mois ?',
    say: 'Ce qu’il te restera une fois tout payé.',
    picture: [
      { kind: 'figure', label: 'Il te restera le 31', cents: 42_000 },
      { kind: 'bar', share: 0.7 },
    ],
  },
  'shared-expenses': {
    question: 'Partager des dépenses ?',
    say: 'Qui te doit quoi, après un resto ou des vacances.',
    picture: [
      { kind: 'figure', label: 'On te doit', cents: 3_800 },
      { kind: 'row', icon: 'person', label: 'Léa, le resto', cents: 2_400 },
      { kind: 'row', icon: 'person', label: 'Sami, le train', cents: 1_400 },
    ],
  },
  envelopes: {
    question: 'Mettre de côté ?',
    say: 'De l’argent gardé pour un projet.',
    picture: [
      { kind: 'row', icon: 'plane', label: 'Vacances', cents: 60_000 },
      { kind: 'bar', share: 0.4 },
      { kind: 'row', icon: 'car', label: 'Voiture', cents: 90_000 },
      { kind: 'bar', share: 0.75 },
    ],
  },
  investments: {
    question: 'Suivre tes placements ?',
    say: 'PEA, assurance vie, crypto : ce qu’ils valent.',
    picture: [
      { kind: 'figure', label: 'Placé', cents: 640_000 },
      { kind: 'curve' },
    ],
  },
  documents: {
    question: 'Ranger tes papiers ?',
    say: 'Fiches de paie et contrats, à l’abri.',
    picture: [
      { kind: 'row', icon: 'file', label: 'Fiche de paie' },
      { kind: 'row', icon: 'file', label: 'Contrat de travail' },
      { kind: 'row', icon: 'file', label: 'Assurance' },
    ],
  },
  salary: {
    question: 'Comprendre ta paie ?',
    say: 'Où part ton salaire, du brut au net.',
    picture: [
      { kind: 'row', icon: 'receipt', label: 'Brut', cents: 260_000 },
      { kind: 'bar', share: 0.78 },
      { kind: 'row', icon: 'wallet', label: 'Sur ton compte', cents: 203_000 },
    ],
  },
  'month-close': {
    question: 'Faire le point chaque mois ?',
    say: 'Un petit bilan quand le mois est fini.',
    picture: [
      { kind: 'figure', label: 'Mis de côté en décembre', cents: 31_000 },
      { kind: 'row', icon: 'check', label: 'Décembre est bouclé' },
    ],
  },
  'year-review': {
    question: 'Revoir ton année ?',
    say: 'Tes douze mois en un coup d’œil.',
    picture: [
      {
        kind: 'months',
        label: 'De janvier à décembre',
        shares: [
          0.52, 0.65, 0.46, 0.73, 0.6, 0.69, 1, 0.92, 0.56, 0.62, 0.5, 0.77,
        ],
      },
    ],
  },
  assistant: {
    question: 'Demander à une IA ?',
    say: 'Claude ou ChatGPT répond avec tes chiffres.',
    picture: [
      { kind: 'question', text: 'Combien en restos ?' },
      { kind: 'answer', text: '148 € en décembre.' },
    ],
  },
}

/** The last card: the one a newcomer needs least to decide. */
const LAST: ModuleId = 'assistant'

/**
 * The cards, what Capi found first, then the welcome's order, the assistant
 * last. Placements is not asked of someone who just added one (`on`): it is
 * kept.
 */
export function deckCards(
  summary: WelcomeSummary | undefined,
  on: (id: ModuleId) => boolean,
): DeckCard[] {
  const ids = offeredNeeds(summary?.suggested ?? [])
  return [...ids.filter((id) => id !== LAST), LAST].flatMap((id) => {
    const card = CARDS[id]
    if (!card || (id === 'investments' && on(id))) return []
    const say = id === 'subscriptions' ? foundSay(summary) : null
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
 * what was on and not asked (Placements, added just before).
 */
export function deckKept(
  cards: readonly DeckCard[],
  answers: DeckAnswers,
  on: (id: ModuleId) => boolean,
): Set<ModuleId> {
  const kept = new Set(
    cards.filter(({ id }) => answers[id]).map((card) => card.id),
  )
  if (on('investments') && !cards.some(({ id }) => id === 'investments')) {
    kept.add('investments')
  }
  return kept
}

/** The recap's title: « Tu gardes 5 choses ». */
export const deckTitle = (kept: number): string =>
  kept === 0 ? 'On fait simple' : `Tu gardes ${plural(kept, 'chose')}`

/** A card's line in the recap: its question, without the mark. */
export const deckLine = (card: DeckCard): string =>
  card.question.replace(/\s*\?$/u, '')

/** How far a card is pulled, in points, for the swipe to be an answer. */
export const DECK_SWIPE = 90

/** The month shown on the tilted phone of « Voir un exemple », made up. */
export const EXAMPLE_PEEK = {
  label: 'Dépensé en décembre',
  cents: 148_200,
  rows: [
    { icon: 'home', tone: 'chart1', label: 'Logement', cents: 64_000 },
    { icon: 'cart', tone: 'chart2', label: 'Courses', cents: 31_200 },
    { icon: 'fun', tone: 'chart5', label: 'Sorties', cents: 14_800 },
  ],
} as const
