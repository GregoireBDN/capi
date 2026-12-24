import type {
  AnswerCryptoMovementDto,
  CryptoAnsweredItemDto,
  CryptoPendingItemDto,
  CryptoPendingCandidateDto,
} from '#/api/types.gen'

import { currentDay } from '@capi/shared/calendar'
import { coins } from '@capi/shared/crypto-format'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'

/*
 * Words of « À préciser » (#373): one question per movement the app could
 * not explain, and what each answer says. Quantities are exact text.
 */

function day(iso: string): string {
  return currentDay(new Date(iso))
}

/** « 3 févr. », with the year when it is not this one. */
function shortDay(iso: string, now: Date = new Date()): string {
  return formatShortDay(day(iso), currentDay(now).slice(0, 4))
}

/** « D’où viennent ces 0,1 BTC ? » */
export function question(item: CryptoPendingItemDto): string {
  if (item.type === 'opening') {
    return `Prix de revient de vos ${coins(item)} arrivés avant le ${shortDay(item.at)} ?`
  }
  return item.type === 'arrival'
    ? `D’où viennent ces ${coins(item)} ?`
    : `Où sont partis ces ${coins(item)} ?`
}

/** When it happened: « Arrivés entre le 3 et le 10 févr. », « Partis le 3 févr. ». */
export function whenText(item: CryptoPendingItemDto, now = new Date()): string {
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
  candidate: CryptoPendingCandidateDto,
  symbol: string,
  now = new Date(),
): string {
  return `${candidate.accountName} · ${coins({ quantity: candidate.quantity, symbol })} · ${shortDay(candidate.at, now)}`
}

/** « 0,1 BTC reçus gratuitement », « 0,2 BTC vers Binance »… */
export function answeredText(item: CryptoAnsweredItemDto): string {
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
export function savedText(
  item: CryptoPendingItemDto,
  body: AnswerCryptoMovementDto,
) {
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
