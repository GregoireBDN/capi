/**
 * Words of « À préciser » (#373), for the web and the phone: one question
 * per movement the app could not explain, the answers it offers, and what
 * each answer says. Quantities are exact text.
 */

import { currentDay } from './calendar'
import { coins } from './crypto-format'
import { formatCents } from './money'
import { formatShortDay } from './period'
import { plural } from './plural'

export type PendingType = 'opening' | 'arrival' | 'departure'
export type PendingAnswerKind = 'transfer' | 'bought' | 'gift' | 'disposed'

export interface PendingCandidate {
  movementId: string
  accountName: string
  quantity: string
  at: string
}

/** A movement the app can't explain. */
export interface PendingItem {
  movementId: string
  type: PendingType
  symbol: string
  quantity: string
  from: string
  at: string
  candidates: readonly PendingCandidate[]
}

/** A movement already answered. */
export interface AnsweredItem {
  type: PendingType
  symbol: string
  quantity: string
  answer: PendingAnswerKind
  costCents: number | null
  counterpartAccountName: string | null
}

/** What is sent as an answer. */
export interface PendingAnswer {
  answer: PendingAnswerKind
  counterpartMovementId?: string
  costCents?: number
}

function day(iso: string): string {
  return currentDay(new Date(iso))
}

/** « 3 févr. », with the year when it is not this one. */
function shortDay(iso: string, now: Date = new Date()): string {
  return formatShortDay(day(iso), currentDay(now).slice(0, 4))
}

/** « D’où viennent ces 0,1 BTC ? » */
export function question(item: PendingItem): string {
  if (item.type === 'opening') {
    return `Prix de revient de vos ${coins(item)} arrivés avant le ${shortDay(item.at)} ?`
  }
  return item.type === 'arrival'
    ? `D’où viennent ces ${coins(item)} ?`
    : `Où sont partis ces ${coins(item)} ?`
}

/** When it happened: « Arrivés entre le 3 et le 10 févr. », « Partis le 3 févr. ». */
export function whenText(item: PendingItem, now = new Date()): string {
  const verb = item.type === 'departure' ? 'Partis' : 'Arrivés'
  if (item.type === 'opening') {
    return 'Lus à la première lecture : leur coût n’est pas connu'
  }
  const from = day(item.from)
  const to = day(item.at)
  return from === to
    ? `${verb} le ${shortDay(item.at, now)}`
    : `${verb} entre le ${shortDay(item.from, now)} et le ${shortDay(item.at, now)}`
}

/** « Coinbase · 0,5 BTC · 2 févr. » */
export function candidateText(
  candidate: PendingCandidate,
  symbol: string,
  now = new Date(),
): string {
  return `${candidate.accountName} · ${coins({ quantity: candidate.quantity, symbol })} · ${shortDay(candidate.at, now)}`
}

/** « 0,1 BTC reçus gratuitement », « 0,2 BTC vers Binance »… */
export function answeredText(item: AnsweredItem): string {
  const what = coins(item)
  switch (item.answer) {
    case 'transfer':
      return item.type === 'departure'
        ? `${what} vers ${item.counterpartAccountName ?? 'un autre compte'}`
        : `${what} depuis ${item.counterpartAccountName ?? 'un autre compte'}`
    case 'gift':
      return `${what} reçus gratuitement`
    case 'bought':
      return `${what} achetés ${formatCents(item.costCents ?? 0)}`
    case 'disposed':
      return `${what} vendus ou donnés`
  }
}

/** What was answered, as the toast says it. */
export function savedText(item: PendingItem, body: PendingAnswer) {
  switch (body.answer) {
    case 'transfer':
      return item.type === 'departure'
        ? 'Départ relié à son arrivée'
        : 'Arrivée reliée à son envoi'
    case 'bought':
      return 'Prix de revient enregistré'
    case 'gift':
      return 'Reçus gratuitement : coût 0 €'
    case 'disposed':
      return 'Vendus ou donnés'
  }
}

/** What a tap on an answer does: another page, or the answer itself. */
export interface PendingChoice {
  label: string
  hint: string
  next: 'pick' | 'cost' | PendingAnswer
}

/** The answers offered, by the movement's type. */
export function pendingChoices(item: PendingItem): PendingChoice[] {
  const linkable = item.candidates.length > 0
  if (item.type === 'departure') {
    return [
      ...(linkable
        ? [
            {
              label: 'Vers une plateforme',
              hint: 'Ils sont arrivés sur un autre de vos comptes : leur coût les suit.',
              next: 'pick' as const,
            },
          ]
        : []),
      {
        label: 'Vendus ou donnés',
        hint: 'Ils sortent au prix de revient moyen.',
        next: { answer: 'disposed' },
      },
    ]
  }
  return [
    ...(linkable
      ? [
          {
            label: 'Depuis une plateforme',
            hint: 'Envoyés d’un autre de vos comptes : leur coût les suit.',
            next: 'pick' as const,
          },
        ]
      : []),
    {
      label: 'Achetés ailleurs',
      hint: 'Indiquez ce qu’ils vous ont coûté.',
      next: 'cost',
    },
    {
      label: 'Reçus gratuitement',
      hint: 'Un cadeau, un airdrop, des récompenses : coût 0 €.',
      next: { answer: 'gift' },
    },
  ]
}

/** The page's title once an answer asks for more. */
export function pendingStepTitle(
  item: PendingItem,
  step: 'choice' | 'pick' | 'cost',
): string {
  if (step === 'pick')
    return item.type === 'departure'
      ? 'Vers quel compte ?'
      : 'Depuis quel envoi ?'
  return step === 'cost' ? 'Prix de revient' : question(item)
}

/** Under « À préciser »: how many wait, or that none does. */
export function pendingStatus(count: number): string {
  return count > 0
    ? `${plural(count, 'mouvement', 'mouvements')} dont l’app ne connaît pas l’origine : leur coût compte dès votre réponse.`
    : 'Tout est précisé.'
}
