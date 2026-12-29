/**
 * The conversation with the assistant (#1670), the web's and the phone
 * app's: what was asked, what was answered, and what is sent next. It lives
 * in the open panel only: nothing of it is stored, on the phone nor on the
 * server, so each question carries what the previous answer was about.
 */

import { ALL_MONTHS } from './transaction-search'
import type { TransactionsSearch } from './transaction-search'

/** What the conversation reads of the API's reply. */
export interface ConversationReply {
  readonly shape: string
  readonly about: object | null
  readonly choices: readonly { readonly label: string }[]
  readonly followUps: readonly string[]
}

type ChoiceOf<Reply extends ConversationReply> = Reply['choices'][number]

/** What the user asks: their words, or a choice for the same words. */
export interface Asking<Reply extends ConversationReply> {
  readonly question: string
  readonly choice?: ChoiceOf<Reply>
}

/** A question and its answer: two bubbles. */
export interface Turn<Reply extends ConversationReply> extends Asking<Reply> {
  readonly id: number
  readonly state: 'asking' | 'answered' | 'failed'
  readonly reply: Reply | null
}

export type TalkEvent<Reply extends ConversationReply> =
  | { readonly type: 'ask'; readonly turn: Turn<Reply> }
  | { readonly type: 'answer'; readonly id: number; readonly reply: Reply }
  | { readonly type: 'fail'; readonly id: number }

/** The next turn, or the same one asked again. */
export function nextTurn<Reply extends ConversationReply>(
  turns: readonly Turn<Reply>[],
  asking: Asking<Reply>,
): Turn<Reply> {
  const last = turns.at(-1)
  // One that failed is asked again in place, not twice in the conversation.
  const id = last ? (last.state === 'failed' ? last.id : last.id + 1) : 0
  return { ...asking, id, state: 'asking', reply: null }
}

export function talk<Reply extends ConversationReply>(
  turns: readonly Turn<Reply>[],
  event: TalkEvent<Reply>,
): readonly Turn<Reply>[] {
  if (event.type === 'ask')
    return [...turns.filter(({ id }) => id !== event.turn.id), event.turn]
  return turns.map((turn) => {
    if (turn.id !== event.id) return turn
    return event.type === 'answer'
      ? { ...turn, state: 'answered', reply: event.reply }
      : { ...turn, state: 'failed' }
  })
}

export const isAsking = <Reply extends ConversationReply>(
  turns: readonly Turn<Reply>[],
): boolean => turns.at(-1)?.state === 'asking'

/** What the user's bubble says: the choice tapped, else their words. */
export const saidBy = <Reply extends ConversationReply>({
  question,
  choice,
}: Asking<Reply>): string => choice?.label ?? question

/** What the last answer was about, for « Et en novembre ? ». */
export function lastSubject<Reply extends ConversationReply>(
  turns: readonly Turn<Reply>[],
): Exclude<Reply['about'], null> | undefined {
  for (const { reply } of [...turns].reverse())
    if (reply?.about) return reply.about as Exclude<Reply['about'], null>
  return undefined
}

/** The pills over the field: what else it may have been, what to ask next. */
export function pillsAfter<Reply extends ConversationReply>(
  turns: readonly Turn<Reply>[],
): { instead: Asking<Reply>[]; next: Asking<Reply>[] } {
  const last = turns.at(-1)
  if (!last?.reply) return { instead: [], next: [] }
  const { shape, choices, followUps } = last.reply
  return {
    // The bubble itself holds the choices when they are the answer.
    instead: shape === 'choices' ? [] : choicesOf(last, choices),
    next: followUps.map((question) => ({ question })),
  }
}

/** Choices are for the words already typed: the same question, sent again. */
export function choicesOf<Reply extends ConversationReply>(
  { question }: Asking<Reply>,
  choices: Reply['choices'],
): Asking<Reply>[] {
  return choices.map((choice) => ({ question, choice }))
}

/** The operations an answer leads to, as Opérations filters them. */
export function operationsOf({
  month,
  categoryId,
  accountId,
  q,
}: Record<
  'month' | 'categoryId' | 'accountId' | 'q',
  string | null
>): TransactionsSearch {
  return {
    month: month ?? ALL_MONTHS,
    ...(categoryId && { category: categoryId }),
    ...(accountId && { account: accountId }),
    ...(q && { q }),
  }
}
