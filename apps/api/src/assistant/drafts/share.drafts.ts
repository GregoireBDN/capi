import { Injectable } from '@nestjs/common'
import { type TransactionDto, TransactionsService } from '#/transactions'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { operationRow } from '../answers/scope'
import { DebtDrafts } from './debt.drafts'
import { type Draft, newDraft } from './draft'
import {
  amountsSaid,
  isOwedByMe,
  readFraction,
  saysEach,
  saysTheirPart,
} from './money-said'
import { OperationDrafts } from './operation.drafts'
import { idsOf, peopleSaid } from './people-said'
import { prepared } from './prepared'
import { Said } from './said'
import { categorySaid, thingSaid } from './thing-said'
import {
  AMONG,
  isWhole,
  nameOf,
  narrowed,
  OFFERED,
  OTHERS,
  pillOf,
  tappedOf,
} from './which-one'
import { isReply, WithPerson } from './with-person'

const LAST = /\bdernier(?:e|es|s)?\b/
/** What is set once for a category or a subscription. */
const ALWAYS =
  /\b(?:toujours|tous les mois|chaque (?:mois|fois)|a chaque fois|d habitude)\b/

/** An expense of an account of the user's, that nobody shares yet. */
const isShareable = (item: TransactionDto) =>
  isWhole(item) && item.amountCents < 0 && item.shares.length === 0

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
    private readonly debts: DebtDrafts,
  ) {}

  readonly answers: Answers = { share: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    // « Je dois 20 € à Hugo »: the other way round (#1936).
    if (asked.draft ? asked.draft.kind === 'debt' : isOwedByMe(said))
      return this.debts.prepare(asked)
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
          otherIds: draft.otherIds,
          personName: draft.personName,
          partBps: draft.partBps,
          isEach: draft.isEach,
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

  /** One of those offered, by its key. */
  private async tapped(asked: Asked) {
    return tappedOf(asked, await this.newest())
  }

  /** Those the sentence may speak of, the newest first. */
  private async find(
    { amountCents, partCents }: Draft,
    asked: Asked,
  ): Promise<TransactionDto[]> {
    const { items } = await this.transactions.list({
      ...narrowed(asked),
      kind: 'expense',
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
    const parts = await this.people.partsOf(going, asked, {
      title,
      cents,
      thing,
    })
    if (isReply(parts)) return parts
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
        shares: parts,
      }),
    })
  }
}

/** « 10 € pour lui » is a part, « 30 € de courses » the whole. */
function read(asked: Asked, said: Said): Draft {
  const [amount = null, other = null] = amountsSaid(asked.question)
  const isPart = saysTheirPart(said) || (amount !== null && saysEach(said))
  // « 60 € de resto, Léa me doit 20 € »: the whole, then their part.
  const isBoth = isPart && amount !== null && other !== null
  return newDraft('share', {
    ...peopleSaid(asked),
    amountCents: isBoth
      ? Math.max(amount, other)
      : isPart
        ? null
        : asked.details.amount,
    partCents: isBoth
      ? Math.min(amount, other)
      : isPart
        ? asked.details.amount
        : null,
    // « Léa me doit le tiers » says no amount.
    partBps: isPart && amount !== null ? null : readFraction(said),
    isEach: saysEach(said),
  })
}

/** It is narrowed by something: a shop, a category, a day, an amount. */
const saysWhich = (asked: Asked, { amountCents }: Draft): boolean =>
  [
    categorySaid(asked) ?? null,
    thingSaid(asked),
    asked.details.period,
    amountCents,
  ].some((one) => one !== null)

/** What is shared once for all: with the person, not on one expense. */
function notHere(asked: Asked, said: Said): Reply | undefined {
  if (!said.says(ALWAYS)) return undefined
  const [id] = idsOf(peopleSaid(asked))
  const person = asked.known.people.find((one) => one.id === id)
  return reply('text', 'Un partage habituel se règle chez la personne.', {
    link: person
      ? linkToThing(person.name, `/owed/${person.id}`)
      : linkTo('/owed'),
  })
}
