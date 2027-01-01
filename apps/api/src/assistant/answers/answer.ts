import { SEARCH_PAGES } from '@capi/shared/search-pages'
import type { AssistantReplyDto, ReplyShape } from '../dto/reply.dto'
import type { Draft } from '../drafts/draft'
import type { IntentId } from '../intents'
import type { ReadDocuments } from '../session-documents'
import type { KnownNames, QuestionDetails } from '../reading/details'

/** A question once read: what every answer is built from. */
export interface Asked {
  readonly question: string
  readonly details: QuestionDetails
  readonly known: KnownNames
  /** `YYYY-MM-DD` in Europe/Paris. */
  readonly today: string
  readonly now: Date
  /** « Des infos sur… »: all there is on it, not one figure. */
  readonly broad: boolean
  /** Its period holds months to draw (`over-months.ts`). */
  readonly drawn: boolean
  /** The vault of the session that asks, `null` while it is closed. */
  readonly readDocuments: ReadDocuments
  /** What was being prepared, once the question completed it (#1675). */
  readonly draft: Draft | null
}

/** A reply without what the service adds: what it was about, how read. */
export type Reply = Omit<AssistantReplyDto, 'about' | 'read'>
export type Answer = (asked: Asked) => Promise<Reply>
export type Answers = Partial<Record<IntentId, Answer>>

/** Rows shown in a bubble: the page has them all. */
export const ROWS_SHOWN = 5

export function reply(
  shape: ReplyShape,
  title: string,
  rest: Partial<Reply> = {},
): Reply {
  return {
    shape,
    title,
    thing: null,
    amountCents: null,
    words: null,
    caption: null,
    gauge: null,
    chart: null,
    rows: [],
    note: null,
    knownUntil: null,
    link: null,
    choices: [],
    draft: null,
    prepared: null,
    followUps: [],
    ...rest,
  }
}

/** A page as the menus name it. */
export function pageName(page: string): string {
  return SEARCH_PAGES.find(({ path }) => path === page)?.name ?? page
}

/** The way to a page of `SEARCH_PAGES`, under its own name. */
export function linkTo(
  page: string,
  period: string | null = null,
): Reply['link'] {
  return { label: pageName(page), page, operations: null, period }
}

/** The way to the page of one thing: an account, a person… */
export function linkToThing(label: string, page: string): Reply['link'] {
  return { label, page, operations: null, period: null }
}

/** What answers a question that only asked whether. */
export const yesOrNo = (is: boolean) => (is ? 'Oui' : 'Non')

export const capital = (words: string) =>
  words[0].toUpperCase() + words.slice(1)
