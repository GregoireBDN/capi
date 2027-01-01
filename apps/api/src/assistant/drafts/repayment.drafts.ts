import { Injectable } from '@nestjs/common'
import { addDays } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import {
  ContactsService,
  LinkedService,
  LINKS_MAX,
  transferOptions,
} from '#/owed'
import { type TransactionDto, TransactionsService } from '#/transactions'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import type { AssistantPreparedItemDto } from '../dto/draft.dto'
import { type Draft, newDraft } from './draft'
import { prepared } from './prepared'
import { Said } from './said'

const OFFERED = 4
/** A transfer older than that is no news. */
const DAYS_BACK = 60
const AMONG = 50

/** Let go, or taken back: on the person's page only. */
const LETS_GO = /\b(?:oubli\w*|annul\w*|laisse tomber|efface\w*|supprim\w*)\b/
const BY_ME =
  /\b(?:(?:j ai|on a|je|je l ai|je les ai) (?:lui |leur |tout )?(?:rembours\w*|rend\w*|regle\w*|paye\w*|donne\w*|vire\w*|envoy\w*|verse\w*)|j ai fait un virement|remboursement (?:a|pour))\b/
const TO_ME = /\b(?:(?:m|nous) (?:a|ont)|remboursement d[eu]|recu)\b/
const ALL = /\b(?:tout|totalite|en entier|ce qu (?:il|elle) me devait)\b/
const TRANSFER = /\b(?:virements?|vire|transfere|transfert)\b/
const OTHERWISE =
  /\b(?:liquide|especes|cash|main a main|en nature|cheque|autrement|pas par virement|lydia|paypal|wero)\b/

/** Said again of one that is being prepared. */
export const saysAll = (said: Said): boolean => said.says(ALL)
export function readWay(said: Said): boolean | null {
  if (said.says(OTHERWISE)) return false
  return said.says(TRANSFER) ? true : null
}

const direction = (said: Said): boolean | null => {
  if (said.says(BY_ME)) return false
  return said.says(TO_ME) ? true : null
}

type Person = Awaited<ReturnType<ContactsService['listContacts']>>[number]
type Item = Awaited<ReturnType<typeof transferOptions>>['items'][number]

const owedBy = (person: Person, isMoneyIn: boolean) =>
  isMoneyIn ? person.owedToMeCents : person.iOweCents

const linkToPerson = ({ id, name }: Person) => linkToThing(name, `/owed/${id}`)

/** How much of each, the oldest first, until the amount is used up. */
function spread(cents: number, items: readonly Item[]) {
  let left = cents
  return items.flatMap(({ id, leftCents }): AssistantPreparedItemDto[] => {
    const amountCents = Math.min(left, leftCents)
    left -= amountCents
    return amountCents > 0 ? [{ receivableId: id, amountCents }] : []
  })
}

/**
 * A repayment, prepared from a sentence (#1929): « Léa m’a remboursé 30 € ».
 * Its transfer is looked for first: noted without it, the transfer would
 * count as an income. The user saves it, as the person's page does.
 */
@Injectable()
export class RepaymentDrafts {
  constructor(
    private readonly database: DatabaseService,
    private readonly contacts: ContactsService,
    private readonly linked: LinkedService,
    private readonly transactions: TransactionsService,
  ) {}

  readonly answers: Answers = { settle_up: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    const draft = asked.draft ?? read(asked, said)
    const people = await this.contacts.listContacts()
    const person = people.find(({ id }) => id === draft.personId)
    if (!asked.draft && said.says(LETS_GO))
      return reply('text', 'Ça se fait chez la personne.', {
        link: person ? linkToPerson(person) : linkTo('/owed'),
      })
    if (!person) return whoIsIt(draft, people)
    // Nothing says which way: the one where something is owed.
    const isMoneyIn =
      draft.isMoneyIn ?? (person.owedToMeCents > 0 || person.iOweCents === 0)
    return this.withPerson({ ...draft, isMoneyIn }, person, asked)
  }

  private async withPerson(
    draft: Draft,
    person: Person,
    asked: Asked,
  ): Promise<Reply> {
    const isMoneyIn = draft.isMoneyIn === true
    const owed = owedBy(person, isMoneyIn)
    const thing = { kind: 'person', id: person.id } as const
    if (owed <= 0)
      return reply(
        'text',
        isMoneyIn
          ? `${person.name} ne vous doit rien.`
          : `Vous ne devez rien à ${person.name}.`,
        { thing, link: linkToPerson(person) },
      )
    const cents = draft.isAll ? owed : draft.amountCents
    if (cents === null || cents > owed)
      return reply(
        'text',
        cents === null
          ? 'Combien ?'
          : 'C’est plus que ce qui reste dû. Combien ?',
        {
          thing,
          draft: { ...draft, amountCents: null, isAll: false, asks: 'amount' },
          rows: [
            fact('owed', isMoneyIn ? 'On vous doit' : 'Vous devez', {
              amountCents: owed,
              detail: person.name,
            }),
          ],
          followUps: ['Tout'],
        },
      )
    return this.withAmount({ ...draft, amountCents: cents }, person, asked)
  }

  private async withAmount(
    draft: Draft,
    person: Person,
    asked: Asked,
  ): Promise<Reply> {
    const thing = { kind: 'person', id: person.id } as const
    const transfer =
      draft.byTransfer === false
        ? undefined
        : await this.transferOf(draft, person, asked.today)
    if (!transfer && draft.byTransfer === null)
      return reply('text', 'Par virement ?', {
        thing,
        draft: { ...draft, asks: 'way' },
        followUps: ['Par virement', 'Autrement'],
      })
    if (!transfer && draft.byTransfer)
      return reply('text', 'Ce virement n’est pas encore dans vos relevés.', {
        link: linkTo('/import'),
      })
    const items = await this.itemsOf(draft, person, transfer)
    if (items.length === 0 || items.length > LINKS_MAX)
      return reply('text', 'Ça se note chez la personne.', {
        link: linkToPerson(person),
      })
    return reply('text', person.name, {
      thing,
      draft: { ...draft, asks: null },
      // For an app of before the card (#1675): the page where it is done.
      link: linkToPerson(person),
      prepared: prepared({
        kind: 'repayment',
        name: person.name,
        amountCents: draft.amountCents,
        isMoneyIn: draft.isMoneyIn === true,
        transactionId: transfer?.id ?? null,
        date: transfer?.bookingDate ?? draft.date ?? asked.today,
        shares: [
          {
            personId: person.id,
            name: person.name,
            amountCents: draft.amountCents!,
          },
        ],
        items,
      }),
    })
  }

  /** What it pays back: the items that add up to it, else the oldest. */
  private async itemsOf(
    { amountCents, isMoneyIn }: Draft,
    person: Person,
    transfer: TransactionDto | undefined,
  ): Promise<AssistantPreparedItemDto[]> {
    const cents = amountCents!
    const { items, suggestion, exact } = await transferOptions(
      { db: this.database.db, linked: this.linked },
      {
        amountCents: isMoneyIn ? cents : -cents,
        availableCents: cents,
        labels: [],
        transactionId: transfer?.id,
      },
      { contactId: person.id },
    )
    if (exact) return suggestion
    const parts = spread(cents, items)
    const noted = parts.reduce((sum, part) => sum + part.amountCents, 0)
    return noted === cents ? parts : []
  }

  /**
   * The transfer of that amount that says their name; any of that amount
   * once the user said it was one: the card says which.
   */
  private async transferOf(
    { amountCents, isMoneyIn, byTransfer, date }: Draft,
    person: Person,
    today: string,
  ): Promise<TransactionDto | undefined> {
    const { items } = await this.transactions.list({
      from: date ?? addDays(today, -DAYS_BACK),
      to: date ?? today,
      minAmountCents: amountCents!,
      maxAmountCents: amountCents!,
      limit: AMONG,
    })
    const found = items.filter(
      (item) =>
        item.amountCents > 0 === isMoneyIn &&
        item.accountId !== null &&
        item.expectedRecurringItemId === null &&
        item.splits.length === 0 &&
        item.shares.length === 0 &&
        item.repayments.length === 0,
    )
    const words = [person.name, ...person.matchLabels].map(foldForMatch)
    const theirs = found.find(({ rawLabel }) => {
      const label = ` ${foldForMatch(rawLabel)} `
      return words.some((word) => word && label.includes(` ${word} `))
    })
    return theirs ?? (byTransfer ? found.at(0) : undefined)
  }
}

function read({ details, today }: Asked, said: Said): Draft {
  const { amount, personId, period } = details
  const isDay = period?.unit === 'day' && period.from <= today
  return newDraft('repayment', {
    personId,
    amountCents: amount,
    isAll: amount === null && saysAll(said),
    isMoneyIn: direction(said),
    byTransfer: readWay(said),
    date: isDay ? period.from : null,
  })
}

function whoIsIt(draft: Draft, people: readonly Person[]): Reply {
  const isMoneyIn = draft.isMoneyIn ?? true
  const open = people
    .filter((one) => owedBy(one, isMoneyIn) > 0)
    .sort((a, b) => owedBy(b, isMoneyIn) - owedBy(a, isMoneyIn))
  if (open.length === 0)
    return reply(
      'text',
      isMoneyIn ? 'Personne ne vous doit rien.' : 'Vous ne devez rien.',
      { link: linkTo('/owed') },
    )
  return reply(
    'text',
    isMoneyIn ? 'Qui vous a remboursé ?' : 'Qui avez-vous remboursé ?',
    {
      draft: { ...draft, isMoneyIn, personId: null, asks: 'person' },
      followUps: open.slice(0, OFFERED).map(({ name }) => name),
    },
  )
}
