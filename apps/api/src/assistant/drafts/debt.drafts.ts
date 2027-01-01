import { Injectable } from '@nestjs/common'
import { foldForMatch } from '#/common/fold-for-match'
import { ManualTransactionsService, TransactionsService } from '#/transactions'
import {
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import { isAside } from '../reading/sought'
import { type Draft, newDraft, WHOLE_BPS } from './draft'
import { amountsSaid, fractionOf, readFraction, saysPaid } from './money-said'
import { dayOf, labelOf, usualCategory, whichCategory } from './new-entry'
import { idsOf, peopleSaid } from './people-said'
import { prepared } from './prepared'
import { Said } from './said'
import { categorySaid, thingSaid } from './thing-said'

/** Names offered when none was said. */
const OFFERED = 4
/** Highest amount entered by hand: 1 000 000 €. */
const MOST_CENTS = 100_000_000

/** « Pour nous », « ma part »: not all of it is the user's. */
const FOR_SEVERAL = /\b(?:pour nous|ma part|et moi)\b/
/** What says who and how, never what it was for. */
const AROUND = [
  /\b(?:je (?:lui |leur |te )?dois|(?:m |nous )?a (?:paye|avance|regle|invite)|il me reste a payer)\b(?: moi)?/,
  /\b(?:pour|a) (?:\S+ et )?(?:moi|nous)(?: (?:deux|trois|quatre))?\b/,
  /\bma part\b.*$/,
]
const NAME = String.raw`(\p{Lu}[\p{L}’'-]+)`
/** « Zoé a payé », « je dois 20 € à Zoé »: in no contact yet. */
const NEW_PAYER = [
  new RegExp(String.raw`^${NAME} (?:(?:m|nous)[’' ])?a `, 'u'),
  new RegExp(String.raw`\bdois\b.* à ${NAME}`, 'u'),
]

/**
 * What someone paid for the user, or what the user owes (#1936): « Hugo a
 * payé 40 € de courses pour moi ». On none of the user's accounts: noted as
 * « Quelqu’un a payé pour moi » does, once the user saves it.
 */
@Injectable()
export class DebtDrafts {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly manual: ManualTransactionsService,
  ) {}

  async prepare(asked: Asked): Promise<Reply> {
    return this.nextOf(asked.draft ?? (await this.read(asked)), asked)
  }

  private async read(asked: Asked): Promise<Draft> {
    const { today } = asked
    const filed = categorySaid(asked)
    const category = filed?.kind === 'expense' ? filed : undefined
    return newDraft('debt', {
      ...sums(asked),
      ...payer(asked),
      // Read again with « la moitié », « plutôt avec Léa ».
      isShared: true,
      isMoneyIn: false,
      categoryId:
        category?.id ??
        (await usualCategory(this.transactions, thingSaid(asked), false)),
      name: nameOf(asked, category),
      date: dayOf(asked, today),
    })
  }

  private async nextOf(draft: Draft, asked: Asked): Promise<Reply> {
    const { known } = asked
    const person = known.people.find(({ id }) => id === draft.personId)
    const name = person?.name ?? draft.personName
    if (!name)
      return reply('text', 'Qui a payé ?', {
        draft: { ...draft, personId: null, otherIds: [], asks: 'person' },
        followUps: offered(draft, asked),
      })
    const bill = draft.amountCents
    if (bill === null || bill > MOST_CENTS)
      return reply('text', 'Combien ?', {
        draft: { ...draft, amountCents: null, asks: 'amount' },
      })
    const category = known.categories.find(({ id }) => id === draft.categoryId)
    if (!category) return whichCategory(this.manual, draft, asked)
    const thing = { kind: 'category', id: category.id } as const
    const title = draft.name ?? category.name
    const part = partOf(draft, bill)
    if (part === null || part > bill)
      return reply(
        'text',
        part === null
          ? 'Combien pour vous ?'
          : 'C’est plus que la dépense. Combien pour vous ?',
        {
          thing,
          draft: { ...draft, partCents: null, partBps: null, asks: 'amount' },
          rows: [fact('whole', title, { amountCents: bill })],
          followUps: ['Tout', 'La moitié'],
        },
      )
    if (!draft.date)
      return reply('text', 'Quel jour ?', {
        thing,
        draft: { ...draft, asks: 'day' },
        followUps: ['Aujourd’hui', 'Hier'],
      })
    return reply('text', title, {
      thing,
      draft: { ...draft, asks: null },
      link: person
        ? linkToThing(person.name, `/owed/${person.id}`)
        : linkTo('/owed'),
      prepared: prepared({
        kind: 'debt',
        name: title,
        label: draft.name,
        categoryId: category.id,
        amountCents: part,
        billCents: bill,
        date: draft.date,
        shares: [{ personId: person?.id ?? null, name, amountCents: part }],
      }),
    })
  }
}

/** The user's part of it, in cents; `null` while nothing says it. */
function partOf({ partCents, partBps }: Draft, bill: number): number | null {
  const part =
    partCents ?? (partBps === null ? null : fractionOf(bill, partBps))
  return part !== null && part >= 1 ? part : null
}

/** The whole, and the user's part of it while it is known. */
function sums({
  question,
  details,
}: Asked): Pick<Draft, 'amountCents' | 'partCents' | 'partBps'> {
  const said = Said.of(question)
  const [amount = details.amount, other = null] = amountsSaid(question)
  if (amount !== null && other !== null)
    return {
      amountCents: Math.max(amount, other),
      partCents: Math.min(amount, other),
      partBps: null,
    }
  // « Je dois 20 € à Hugo pour la moitié du resto »: 20 € all the same.
  const partBps = saysPaid(said) ? readFraction(said) : WHOLE_BPS
  const isAll = partBps === null && !said.says(FOR_SEVERAL)
  return {
    amountCents: amount,
    partCents: null,
    partBps: isAll ? WHOLE_BPS : partBps,
  }
}

/** One of them: who paid, or nobody when two are named. */
function payer(asked: Asked): Pick<Draft, 'personId' | 'personName'> {
  const ids = idsOf(peopleSaid(asked))
  const isPayer = saysPaid(Said.of(asked.question))
  if (ids.length === 1 || (ids.length > 1 && isPayer))
    return { personId: ids[0], personName: null }
  const text = asked.question.normalize('NFC').trim()
  const name = NEW_PAYER.map((one) => one.exec(text)?.[1]).find(Boolean)
  const isName = name && !isAside(foldForMatch(name))
  return {
    personId: null,
    personName: ids.length === 0 && isName ? name : null,
  }
}

/** « 40 € de courses »: neither who paid nor for whom. */
function nameOf(
  asked: Asked,
  category: Asked['known']['categories'][number] | undefined,
): string | null {
  const { personId, personName } = payer(asked)
  const person = asked.known.people.find(({ id }) => id === personId)
  const who = person?.name ?? personName
  const first = who && Said.of(who).plain.split(' ')[0]
  const around = first
    ? [...AROUND, new RegExp(String.raw`\b(?:a )?${first}\b`)]
    : AROUND
  const question = around.reduce(
    (said, words) => said.without(words),
    Said.of(asked.question),
  ).text
  return labelOf({ ...asked, question }, category)
}

function offered(draft: Draft, { known }: Asked): string[] {
  const ids = idsOf(draft)
  const named = known.people.filter(({ id }) => ids.includes(id))
  return (named.length > 0 ? named : known.people)
    .slice(0, OFFERED)
    .map(({ name }) => name)
}
