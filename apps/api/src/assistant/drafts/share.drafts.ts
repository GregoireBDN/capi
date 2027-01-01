import { Injectable } from '@nestjs/common'
import { foldForMatch } from '#/common/fold-for-match'
import { type TransactionDto, TransactionsService } from '#/transactions'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { dayWords } from '../answers/period-words'
import { operationRow } from '../answers/scope'
import { type Draft, newDraft } from './draft'
import { isOwedByMe, readFraction, saysTheirPart } from './money-said'
import { OperationDrafts } from './operation.drafts'
import { prepared } from './prepared'
import { Said } from './said'
import { thingSaid } from './thing-said'
import { isReply, WithPerson } from './with-person'

/** Read among these, the newest first. */
const AMONG = 50
/** Expenses offered when none was said, and beside the one found. */
const OFFERED = 4
const OTHERS = 2

const LAST = /\bdernier(?:e|es|s)?\b/
/** What is set once for a category or a subscription. */
const ALWAYS =
  /\b(?:toujours|tous les mois|chaque (?:mois|fois)|a chaque fois|d habitude)\b/
const INSTEAD = /^(?:non )?plutot /

const nameOf = ({ merchant, rawLabel }: TransactionDto) =>
  merchant?.trim() || rawLabel

/** « Carrefour du 5 novembre »: its key, and its name once tapped. */
const pillOf = (item: TransactionDto, today: string) =>
  `${nameOf(item)} du ${dayWords(item.bookingDate, today)}`

/** An expense of an account of the user's, that nobody shares yet. */
const isShareable = (item: TransactionDto) =>
  item.amountCents < 0 &&
  item.accountId !== null &&
  item.expectedRecurringItemId === null &&
  item.splits.length === 0 &&
  item.shares.length === 0

/**
 * An expense shared with someone, prepared from a sentence (#1929):
 * « partage le resto d’hier avec Léa ». One that is not in Capi yet is
 * added and shared at once. The user saves it, as its page does.
 */
@Injectable()
export class ShareDrafts {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly operations: OperationDrafts,
    private readonly people: WithPerson,
  ) {}

  readonly answers: Answers = { share: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    const elsewhere = asked.draft ? undefined : notHere(asked, said)
    if (elsewhere) return elsewhere
    const draft = asked.draft ?? read(asked, said)
    if (draft.transactionId) {
      const item = await this.transactions
        .findOne(draft.transactionId)
        .catch(() => null)
      if (item && isShareable(item)) return this.withOne(draft, asked, [item])
    }
    return this.whichOne(draft, asked, said)
  }

  private async whichOne(
    draft: Draft,
    asked: Asked,
    said: Said,
  ): Promise<Reply> {
    const tapped = await this.tapped(asked)
    if (tapped) return this.withOne(draft, asked, [tapped])
    const isSaid = saysWhich(asked, draft)
    const found = isSaid || said.says(LAST) ? await this.find(draft, asked) : []
    if (found.length > 0) return this.withOne(draft, asked, found)
    // « J’ai avancé 40 € de courses pour Camille »: on no statement yet.
    if (isSaid && draft.amountCents !== null)
      return this.operations.nextOf(
        await this.operations.read(asked, {
          amountCents: draft.amountCents,
          isMoneyIn: false,
          isShared: true,
          personId: draft.personId,
          partBps: draft.partBps,
        }),
        asked,
      )
    return this.ask(draft, asked, isSaid)
  }

  private async ask(
    draft: Draft,
    { today }: Asked,
    isSaid: boolean,
  ): Promise<Reply> {
    const recent = (await this.newest()).slice(0, OFFERED)
    if (recent.length === 0)
      return reply('text', 'Aucune dépense à partager.', {
        link: linkTo('/transactions'),
      })
    const title = isSaid
      ? 'Je ne la trouve pas. Laquelle ?'
      : 'Quelle dépense ?'
    return reply('text', title, {
      draft: { ...draft, amountCents: null, asks: 'operation' },
      rows: recent.map(operationRow),
      followUps: recent.map((item) => pillOf(item, today)),
    })
  }

  private async newest(): Promise<TransactionDto[]> {
    const { items } = await this.transactions.list({
      kind: 'expense',
      limit: AMONG,
    })
    return items.filter(isShareable)
  }

  /** One of those offered: a label may say nothing a question is read by. */
  private async tapped({ question, today }: Asked) {
    const said = foldForMatch(question).replace(INSTEAD, '')
    return (await this.newest()).find(
      (item) => foldForMatch(pillOf(item, today)) === said,
    )
  }

  /** Those the sentence may speak of, the newest first. */
  private async find(
    { amountCents, partCents }: Draft,
    asked: Asked,
  ): Promise<TransactionDto[]> {
    const { details } = asked
    const { items } = await this.transactions.list({
      kind: 'expense',
      categoryId: details.categoryId ?? undefined,
      accountId: details.accountId ?? undefined,
      q: thingSaid(asked) ?? undefined,
      from: details.period?.from,
      to: details.period?.to,
      // Their part is no more than the whole.
      minAmountCents: amountCents ?? partCents ?? undefined,
      maxAmountCents: amountCents ?? undefined,
      limit: AMONG,
    })
    return items.filter(isShareable)
  }

  private async withOne(
    draft: Draft,
    asked: Asked,
    [item, ...others]: readonly TransactionDto[],
  ): Promise<Reply> {
    const going: Draft = { ...draft, transactionId: item.id }
    const thing = item.categoryId
      ? ({ kind: 'category', id: item.categoryId } as const)
      : null
    const title = nameOf(item)
    const cents = -item.amountCents
    const part = await this.people.partOf(going, asked, { title, cents, thing })
    if (isReply(part)) return part
    return reply('text', title, {
      thing,
      draft: { ...going, asks: null },
      // For an app of before the card (#1675): the page where it is done.
      link: linkTo('/transactions'),
      followUps: others
        .slice(0, OTHERS)
        .map((other) => `Plutôt ${pillOf(other, asked.today)}`),
      prepared: prepared({
        kind: 'share',
        name: title,
        transactionId: item.id,
        categoryId: item.categoryId,
        amountCents: cents,
        date: item.bookingDate,
        shares: [part],
      }),
    })
  }
}

/** « 10 € pour lui » is a part, « 30 € de courses » the whole. */
function read({ details: { amount, personId } }: Asked, said: Said): Draft {
  const isPart = saysTheirPart(said)
  return newDraft('share', {
    personId,
    amountCents: isPart ? null : amount,
    partCents: isPart ? amount : null,
    partBps: isPart ? null : readFraction(said),
  })
}

/** It is narrowed by something: a shop, a category, a day, an amount. */
const saysWhich = (asked: Asked, { amountCents }: Draft): boolean =>
  [
    asked.details.categoryId,
    thingSaid(asked),
    asked.details.period,
    amountCents,
  ].some((one) => one !== null)

/** What is shared otherwise than one expense with one person. */
function notHere(
  { known, details: { personId } }: Asked,
  said: Said,
): Reply | undefined {
  const person = known.people.find(({ id }) => id === personId)
  const link = person
    ? linkToThing(person.name, `/owed/${person.id}`)
    : linkTo('/owed')
  if (isOwedByMe(said))
    return reply('text', 'Ça se note dans Remboursements.', { link })
  if (said.says(ALWAYS))
    return reply('text', 'Un partage habituel se règle chez la personne.', {
      link,
    })
  const named = known.people.filter(({ name }) => {
    const first = Said.of(name).plain.split(' ')[0]
    return said.plain.split(/[^a-z\d]+/).includes(first)
  })
  return named.length > 1
    ? reply('text', 'À plusieurs, ça se partage dans la dépense.', {
        link: linkTo('/transactions'),
      })
    : undefined
}
