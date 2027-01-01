/**
 * The conversation with the assistant (#1670), the web's and the phone
 * app's: what was asked, what was answered, and what is sent next. It lives
 * in the open panel only: nothing of it is stored, on the phone nor on the
 * server, so each question carries what the previous answer was about.
 */

import { currentMonth, formatMonth, monthOf, monthWord } from './calendar'
import { formatCents, formatWholeEuros } from './money'
import type { LearntWord } from './own-words'
import { ALL_MONTHS } from './transaction-search'
import type { TransactionsSearch } from './transaction-search'

/** Something else a word of the question could have said (#1711). */
interface Other {
  /** On its key: « Octobre ». */
  readonly name: string
  /** In the question, in the place of what it said: « en octobre ». */
  readonly words: string
}
/** Words of the question, as they were typed, and what can take their place. */
interface ReadWords<TOther extends Other> {
  readonly said: string
  readonly others: readonly TOther[]
}

/** What the conversation reads of the API's reply. */
export interface ConversationReply {
  readonly shape: string
  readonly about: object | null
  readonly read: {
    readonly account: ReadWords<
      Other & {
        readonly accountId: string | null
        readonly accountType: string | null
      }
    > | null
    readonly period: ReadWords<
      Other & {
        readonly from: string
        readonly to: string
        readonly unit: string
      }
    > | null
    /** What the answer leaves out: « en ligne ». */
    readonly unused: readonly string[]
    /** What nothing of the user's is called: they can say what it is. */
    readonly unknown: string | null
  }
  readonly choices: readonly {
    readonly intent: string
    readonly label: string
  }[]
  readonly followUps: readonly string[]
  /** What is being prepared, as far as it was said (#1675). */
  readonly draft?: object | null
  /** The last day the statements know, when the figure goes further. */
  readonly knownUntil: string | null
}

type ChoiceOf<TReply extends ConversationReply> = TReply['choices'][number]

/** The two things of a question that a tap changes. */
export type Changeable = 'account' | 'period'
type OtherOf<
  TReply extends ConversationReply,
  TPart extends Changeable,
> = NonNullable<TReply['read'][TPart]>['others'][number]

/** What was tapped in the place of the question's own words. */
export type Instead<TReply extends ConversationReply> = {
  readonly [TPart in Changeable]?: OtherOf<TReply, TPart>
}

/** What the user asks: their words, or a choice for the same words. */
export interface Asking<TReply extends ConversationReply> {
  readonly question: string
  readonly choice?: ChoiceOf<TReply>
  /** The same question, of another account or on other days. */
  readonly instead?: Instead<TReply>
  /** The same question, a word of it just learnt; null once forgotten. */
  readonly learnt?: LearntWord | null
}

/** A question and its answer: two bubbles. */
export interface Turn<
  TReply extends ConversationReply,
  TGiven = unknown,
> extends Asking<TReply> {
  readonly id: number
  readonly state: 'asking' | 'answered' | 'failed'
  readonly reply: TReply | null
  /** What it prepared was saved: the page that has it now. */
  readonly savedOn?: string
  /**
   * Files in the place of a question (#1676), which is then empty: the
   * bubble under them looks at each, so there is no `reply`.
   */
  readonly given?: readonly TGiven[]
}

export type TalkEvent<TReply extends ConversationReply, TGiven = unknown> =
  | { readonly type: 'ask'; readonly turn: Turn<TReply, TGiven> }
  | {
      readonly type: 'answer'
      readonly turn: Turn<TReply, TGiven>
      readonly reply: TReply
    }
  | { readonly type: 'fail'; readonly turn: Turn<TReply, TGiven> }
  | { readonly type: 'saved'; readonly id: number; readonly page: string }
  | { readonly type: 'restart' }

/** What the key that starts over says, on the web and in the app. */
export const NEW_CONVERSATION = 'Nouvelle conversation'

/** The next turn, or the same one asked again. */
export function nextTurn<TReply extends ConversationReply, TGiven>(
  turns: readonly Turn<TReply, TGiven>[],
  asking: Asking<TReply>,
): Turn<TReply, TGiven> {
  const last = turns.at(-1)
  if (!last) return { ...asking, id: 0, state: 'asking', reply: null }
  // One word of it changed: its answer stays in sight until the new one.
  if (asking.instead || asking.learnt !== undefined)
    return { ...asking, id: last.id, state: 'asking', reply: last.reply }
  // One that failed is asked again in place, not twice in the conversation.
  const id = last.state === 'failed' ? last.id : last.id + 1
  return { ...asking, id, state: 'asking', reply: null }
}

/** Files given to Capi (#1676): said like a question, after the others. */
export const givenTurn = <TReply extends ConversationReply, TGiven>(
  turns: readonly Turn<TReply, TGiven>[],
  given: readonly TGiven[],
): Turn<TReply, TGiven> => ({
  id: (turns.at(-1)?.id ?? -1) + 1,
  question: '',
  state: 'answered',
  reply: null,
  given,
})

export function talk<TReply extends ConversationReply, TGiven = unknown>(
  turns: readonly Turn<TReply, TGiven>[],
  event: TalkEvent<TReply, TGiven>,
): readonly Turn<TReply, TGiven>[] {
  if (event.type === 'restart') return []
  if (event.type === 'ask')
    return [...turns.filter(({ id }) => id !== event.turn.id), event.turn]
  if (event.type === 'saved')
    return turns.map((turn) =>
      turn.id === event.id ? { ...turn, savedOn: event.page } : turn,
    )
  return turns.map((turn) => {
    // The very turn that was asked: an answer that comes after a new start
    // finds nothing to fill.
    if (turn !== event.turn) return turn
    return event.type === 'answer'
      ? { ...turn, state: 'answered', reply: event.reply }
      : { ...turn, state: 'failed', reply: null }
  })
}

export const isAsking = <TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): boolean => turns.at(-1)?.state === 'asking'

/** No « ? » nor quote alone on its line. */
export const unbroken = (text: string): string =>
  text.replace(/« /g, '«\u00a0').replace(/ (?=[?!:;»])/g, '\u00a0')

/** What the user's bubble says: the choice tapped, else their words. */
export const saidBy = <TReply extends ConversationReply>({
  question,
  choice,
}: Asking<TReply>): string => unbroken(choice?.label ?? question)

/** What the last answer was about, for « Et en novembre ? ». */
export function lastSubject<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): Exclude<TReply['about'], null> | undefined {
  for (const { reply } of [...turns].reverse())
    if (reply?.about) return reply.about as Exclude<TReply['about'], null>
  return undefined
}

/**
 * What is being prepared, for « plutôt 400 »: the last answer's, until it is
 * saved or something else is asked.
 */
export function lastDraft<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
): NonNullable<TReply['draft']> | undefined {
  const last = turns.at(-1)
  if (!last || last.savedOn !== undefined) return undefined
  return last.reply?.draft ?? undefined
}

/** An entry corrected since has no key left: the newer one does. */
export const isReplaced = <TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
  { id }: Turn<TReply>,
): boolean => turns.some((turn) => turn.id > id && Boolean(turn.reply?.draft))

/** What a question sends: nothing of it is kept on the other side. */
export interface AskedBody<TReply extends ConversationReply> {
  question: string
  intent?: ChoiceOf<TReply>['intent']
  previous?: Exclude<TReply['about'], null>
  draft?: NonNullable<TReply['draft']>
  instead?: {
    account?: Pick<OtherOf<TReply, 'account'>, 'accountId' | 'accountType'>
    period?: Pick<OtherOf<TReply, 'period'>, 'from' | 'to' | 'unit'>
  }
}

/** What was tapped, without the words it is said with. */
function insteadBody<TReply extends ConversationReply>({
  account,
  period,
}: Instead<TReply>): AskedBody<TReply>['instead'] {
  return {
    ...(account && {
      account: {
        accountId: account.accountId,
        accountType: account.accountType,
      },
    }),
    ...(period && {
      period: { from: period.from, to: period.to, unit: period.unit },
    }),
  }
}

/** Asks, then tells the conversation what came back. */
export async function converse<
  TReply extends ConversationReply,
  TGiven = unknown,
>({
  turns,
  asking,
  tell,
  send,
}: {
  turns: readonly Turn<TReply, TGiven>[]
  asking: Asking<TReply>
  tell: (event: TalkEvent<TReply, TGiven>) => void
  send: (body: AskedBody<TReply>) => Promise<TReply>
}): Promise<void> {
  const turn = nextTurn(turns, asking)
  tell({ type: 'ask', turn })
  try {
    // Asked again in place, it goes on from what came before it.
    const before = turns.filter(({ id }) => id !== turn.id)
    const reply = await send({
      question: turn.question,
      intent: turn.choice?.intent,
      previous: lastSubject(before),
      draft: lastDraft(before),
      instead: turn.instead && insteadBody(turn.instead),
    })
    tell({ type: 'answer', turn, reply })
  } catch {
    tell({ type: 'fail', turn })
  }
}

/**
 * How far the statements go, said once in a conversation: over the first
 * question whose figure goes further, never in each answer (the owner,
 * 2026-12-30: « ça va se répéter à chaque message »).
 */
export function statementsLine<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
  thisYear = currentMonth().slice(0, 4),
): { readonly turnId: number; readonly words: string } | null {
  for (const { id, reply } of turns)
    if (reply?.knownUntil)
      return {
        turnId: id,
        words: `Vos relevés vont jusqu’au ${longDay(reply.knownUntil, thisYear)}`,
      }
  return null
}

/** To a page as it is, no month nor filter. */
export const linkToPage = (page: string, label = '') => ({
  label,
  page,
  operations: null,
  period: null,
})

/** Where a tap on it leads: Relevés. */
export const STATEMENTS_LINK = linkToPage('/import', 'Relevés')

/** « 19 décembre », « 1er mars 2025 ». */
function longDay(date: string, thisYear: string): string {
  const day = Number(date.slice(8))
  const year = date.slice(0, 4)
  return [
    day === 1 ? '1er' : day,
    monthWord(monthOf(date)),
    ...(year === thisYear ? [] : [year]),
  ].join(' ')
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
  refund,
}: Record<'month' | 'categoryId' | 'accountId' | 'q', string | null> & {
  /** Left out by an API older than the app. */
  refund?: boolean
}): TransactionsSearch {
  return {
    month: month ?? ALL_MONTHS,
    ...(categoryId && { category: categoryId }),
    ...(accountId && { account: accountId }),
    ...(q && { q }),
    ...(refund && { kind: 'refund' }),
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
    wholeEuros,
    caption,
  }: {
    readonly words: string | null
    readonly amountCents: number | null
    /** An estimate: said without its cents. */
    readonly wholeEuros?: boolean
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
  const format = wholeEuros ? formatWholeEuros : formatCents
  const amount = amountCents === null ? null : format(amountCents)
  if (words === null) return { big: amount, inWords: false, under: caption }
  return {
    big: words,
    inWords: true,
    under: [amount, caption].filter(Boolean).join(' ') || null,
  }
}
