/**
 * The conversation with the assistant (#1670), the web's and the phone
 * app's: what was asked, what was answered, and what is sent next. It lives
 * in the open panel only: nothing of it is stored, on the phone nor on the
 * server, so each question carries what the previous answer was about.
 */

import { currentMonth, formatMonth } from './calendar'
import { formatCents } from './money'
import { ALL_MONTHS } from './transaction-search'
import type { TransactionsSearch } from './transaction-search'

/** What the conversation reads of the API's reply. */
export interface ConversationReply {
  readonly shape: string
  readonly about: object | null
  readonly choices: readonly {
    readonly intent: string
    readonly label: string
  }[]
  readonly followUps: readonly string[]
}

type ChoiceOf<TReply extends ConversationReply> = TReply['choices'][number]

/** What the user asks: their words, or a choice for the same words. */
export interface Asking<TReply extends ConversationReply> {
  readonly question: string
  readonly choice?: ChoiceOf<TReply>
}

/** A question and its answer: two bubbles. */
export interface Turn<TReply extends ConversationReply> extends Asking<TReply> {
  readonly id: number
  readonly state: 'asking' | 'answered' | 'failed'
  readonly reply: TReply | null
}

export type TalkEvent<TReply extends ConversationReply> =
  | { readonly type: 'ask'; readonly turn: Turn<TReply> }
  | {
      readonly type: 'answer'
      readonly turn: Turn<TReply>
      readonly reply: TReply
    }
  | { readonly type: 'fail'; readonly turn: Turn<TReply> }
  | { readonly type: 'restart' }

/** What the key that starts over says, on the web and in the app. */
export const NEW_CONVERSATION = 'Nouvelle conversation'

/** The next turn, or the same one asked again. */
export function nextTurn<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
  asking: Asking<TReply>,
): Turn<TReply> {
  const last = turns.at(-1)
  // One that failed is asked again in place, not twice in the conversation.
  const id = last ? (last.state === 'failed' ? last.id : last.id + 1) : 0
  return { ...asking, id, state: 'asking', reply: null }
}

export function talk<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
  event: TalkEvent<TReply>,
): readonly Turn<TReply>[] {
  if (event.type === 'restart') return []
  if (event.type === 'ask')
    return [...turns.filter(({ id }) => id !== event.turn.id), event.turn]
  return turns.map((turn) => {
    // The very turn that was asked: an answer that comes after a new start
    // finds nothing to fill.
    if (turn !== event.turn) return turn
    return event.type === 'answer'
      ? { ...turn, state: 'answered', reply: event.reply }
      : { ...turn, state: 'failed' }
  })
}

export const isAsking = <TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): boolean => turns.at(-1)?.state === 'asking'

/**
 * What the user's bubble says: the choice tapped, else their words, the
 * « ? » never alone on its line.
 */
export const saidBy = <TReply extends ConversationReply>({
  question,
  choice,
}: Asking<TReply>): string =>
  (choice?.label ?? question).replace(/ (?=[?!:;])/g, '\u00a0')

/** What the last answer was about, for « Et en novembre ? ». */
export function lastSubject<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): Exclude<TReply['about'], null> | undefined {
  for (const { reply } of [...turns].reverse())
    if (reply?.about) return reply.about as Exclude<TReply['about'], null>
  return undefined
}

/** What a question sends: nothing of it is kept on the other side. */
export interface AskedBody<TReply extends ConversationReply> {
  question: string
  intent?: ChoiceOf<TReply>['intent']
  previous?: Exclude<TReply['about'], null>
}

/** Asks, then tells the conversation what came back. */
export async function converse<TReply extends ConversationReply>({
  turns,
  asking,
  tell,
  send,
}: {
  turns: readonly Turn<TReply>[]
  asking: Asking<TReply>
  tell: (event: TalkEvent<TReply>) => void
  send: (body: AskedBody<TReply>) => Promise<TReply>
}): Promise<void> {
  const turn = nextTurn(turns, asking)
  tell({ type: 'ask', turn })
  try {
    const reply = await send({
      question: turn.question,
      intent: turn.choice?.intent,
      previous: lastSubject(turns),
    })
    tell({ type: 'answer', turn, reply })
  } catch {
    tell({ type: 'fail', turn })
  }
}

/** The pills over the field: what else it may have been, what to ask next. */
export function pillsAfter<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): { instead: Asking<TReply>[]; next: Asking<TReply>[] } {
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
export function choicesOf<TReply extends ConversationReply>(
  { question }: Asking<TReply>,
  choices: TReply['choices'],
): Asking<TReply>[] {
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

/** The review's page on what an answer is about: a month, or a year. */
export function periodSearch(
  period: string | null,
): { month: string } | { year: string } | undefined {
  if (!period) return undefined
  return period.includes('-') ? { month: period } : { year: period }
}

/** The figure month by month, as the API gives it. */
interface ReplyChart {
  readonly shape: 'bars' | 'curve'
  readonly months: readonly {
    readonly month: string
    readonly amountCents: number | null
    readonly partial: boolean
  }[]
}

/** A month of an answer's chart. */
export interface ChartMonth {
  readonly month: string
  /** Null when no statement covers it. */
  readonly cents: number | null
  /** Under the figure while it is touched, and read aloud. */
  readonly label: string
  /** Not over, or its statements not all there. */
  readonly partial: boolean
}

export function chartMonths(
  { shape, months }: ReplyChart,
  now: string = currentMonth(),
): ChartMonth[] {
  return months.map(({ month, amountCents, partial }) => ({
    month,
    cents: amountCents,
    label: monthLabel(shape, month, now),
    partial,
  }))
}

/** A curve says what was there at the end of the month. */
function monthLabel(shape: ReplyChart['shape'], month: string, now: string) {
  if (shape === 'bars') return formatMonth(month)
  return month === now
    ? 'Aujourd’hui'
    : `Fin ${formatMonth(month).toLowerCase()}`
}

/** What a bubble says big, and the line under it. */
export interface SaidFigure {
  readonly big: string | null
  /** Words (« 12 fois »), smaller than an amount: they may take two lines. */
  readonly inWords: boolean
  readonly under: string | null
}

/**
 * The figure of an answer: an amount, or what answers in its place (« 12
 * fois »), the amount then under it. A month touched on the chart takes both.
 */
export function saidFigure(
  {
    words,
    amountCents,
    caption,
  }: {
    readonly words: string | null
    readonly amountCents: number | null
    readonly caption: string | null
  },
  marked?: ChartMonth,
): SaidFigure {
  if (marked)
    return {
      big: marked.cents === null ? '–' : formatCents(marked.cents),
      inWords: false,
      under: marked.label,
    }
  const amount = amountCents === null ? null : formatCents(amountCents)
  if (words === null) return { big: amount, inWords: false, under: caption }
  return {
    big: words,
    inWords: true,
    under: [amount, caption].filter(Boolean).join(' ') || null,
  }
}

/** What the bars count: the colour the pages give it. */
export function barTone(
  intent: string | undefined,
): 'expense' | 'income' | 'savings' {
  return intent === 'income' || intent === 'savings' ? intent : 'expense'
}
