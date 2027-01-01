import { Injectable } from '@nestjs/common'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { accountsTable, TRANSACTIONAL_ACCOUNT_TYPES } from '#/database/schema'
import { ManualTransactionsService, TransactionsService } from '#/transactions'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
} from '../answers/answer'
import type { NamedCategory } from '../reading/details'
import { DebtDrafts } from './debt.drafts'
import { type Draft, newDraft } from './draft'
import {
  isOwedByMe,
  isReceived,
  isSharing,
  isToCome,
  readFraction,
  saysEach,
} from './money-said'
import { dayOf, labelOf, usualCategory, whichCategory } from './new-entry'
import { NOBODY, peopleSaid } from './people-said'
import { prepared } from './prepared'
import { Said } from './said'
import { categorySaid, thingSaid } from './thing-said'
import { isReply, WithPerson } from './with-person'

/** Highest amount entered by hand: 1 000 000 €. */
const MOST_CENTS = 100_000_000

/** Between one's own accounts: two sides, on its own panel. */
const MOVES = /\b(?:vire|virements?|transfere\w*|transferts?)\b/

interface Place {
  readonly id: string
  readonly name: string
}

/** Nothing is missing but how it is shared. */
interface Ready {
  readonly cents: number
  readonly category: NamedCategory
  readonly day: string
  readonly place: Place
}

/**
 * An operation, prepared from a sentence (#1929): « note 12 € de parking
 * hier ». The user saves it, as « + » does.
 */
@Injectable()
export class OperationDrafts {
  constructor(
    private readonly database: DatabaseService,
    private readonly transactions: TransactionsService,
    private readonly manual: ManualTransactionsService,
    private readonly people: WithPerson,
    private readonly debts: DebtDrafts,
  ) {}

  readonly answers: Answers = {
    add_transaction: (asked) => this.prepare(asked),
  }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    if (!asked.draft) {
      // « Hugo a payé 40 € pour moi »: on none of the accounts (#1936).
      if (isOwedByMe(said)) return this.debts.prepare(asked)
      const elsewhere = notHere(asked, said)
      if (elsewhere) return elsewhere
    }
    return this.nextOf(asked.draft ?? (await this.read(asked)), asked)
  }

  /** What the sentence says of it; also an expense to share, not noted yet. */
  async read(asked: Asked, rest: Partial<Draft> = {}): Promise<Draft> {
    const { question, details, known, today } = asked
    const said = Said.of(question)
    const category = categorySaid(asked)
    const isMoneyIn = category?.kind === 'income' || isReceived(said)
    const isOfItsKind = category?.kind === (isMoneyIn ? 'income' : 'expense')
    const isShared = isSharing(said) && !isMoneyIn
    return newDraft('operation', {
      amountCents: details.amount,
      categoryId: isOfItsKind
        ? category.id
        : await usualCategory(this.transactions, thingSaid(asked), isMoneyIn),
      name: labelOf(asked, category),
      // « Mon livret », of several: the card names the one it takes.
      accountId:
        details.accountId ??
        known.accounts.find(({ type }) => type === details.accountType)?.id ??
        null,
      date: dayOf(asked, today),
      isMoneyIn,
      isShared,
      ...(isShared ? peopleSaid(asked) : NOBODY),
      partBps: isShared ? readFraction(said) : null,
      isEach: isShared && saysEach(said),
      ...rest,
    })
  }

  /** The first thing missing, or the operation as it would be added. */
  async nextOf(draft: Draft, asked: Asked): Promise<Reply> {
    const { known } = asked
    const cents = draft.amountCents
    if (cents === null || cents < 1 || cents > MOST_CENTS)
      return reply('text', 'Combien ?', {
        draft: { ...draft, amountCents: null, asks: 'amount' },
      })
    const category = known.categories.find(({ id }) => id === draft.categoryId)
    if (!category) return whichCategory(this.manual, draft, asked)
    if (!draft.date)
      return reply('text', 'Quel jour ?', {
        draft: { ...draft, asks: 'day' },
        followUps: ['Aujourd’hui', 'Hier'],
      })
    const place = await this.placeOf(draft.accountId)
    if (!place)
      return reply(
        'text',
        draft.accountId
          ? 'Une opération ne se note pas sur ce compte.'
          : 'Il faut d’abord un compte courant.',
        { link: linkTo('/accounts') },
      )
    return this.withAll(
      draft,
      { cents, category, day: draft.date, place },
      asked,
    )
  }

  /** The account that was named, else the one « + » starts with. */
  private async placeOf(accountId: string | null): Promise<Place | undefined> {
    const a = accountsTable
    const [place] = await this.database.db
      .select({ id: a.id, name: a.name })
      .from(a)
      .where(
        and(
          isNull(a.archivedAt),
          eq(a.balanceOnly, false),
          accountId
            ? and(
                eq(a.id, accountId),
                inArray(a.type, [...TRANSACTIONAL_ACCOUNT_TYPES]),
              )
            : eq(a.type, 'checking'),
        ),
      )
      .orderBy(asc(a.createdAt), asc(a.id))
      .limit(1)
    return place
  }

  private async withAll(
    draft: Draft,
    { cents, category, day, place }: Ready,
    asked: Asked,
  ): Promise<Reply> {
    const isMoneyIn = category.kind === 'income'
    const isShared = draft.isShared && !isMoneyIn
    const title = draft.name ?? category.name
    const thing = { kind: 'category', id: category.id } as const
    const parts = isShared
      ? await this.people.partsOf(draft, asked, { title, cents, thing })
      : null
    if (parts && isReply(parts)) return parts
    const usual =
      parts || isMoneyIn ? [] : await this.people.usual(category.id, cents, day)
    return reply('text', title, {
      thing,
      draft: { ...draft, isMoneyIn, asks: null },
      // For an app of before the card (#1675): the page that lists it.
      link: linkTo('/transactions'),
      followUps: await this.offered(asked, isShared || isMoneyIn, usual),
      prepared: prepared({
        kind: 'operation',
        name: title,
        label: draft.name,
        categoryId: category.id,
        accountId: place.id,
        accountName: place.name,
        amountCents: cents,
        date: day,
        isMoneyIn,
        shares: parts ?? usual,
        isUsualShare: !parts && usual.length > 0,
      }),
    })
  }

  /** « J’ai payé 30 € de resto avec Léa »: shared only once said so. */
  private async offered(
    { question, details, known }: Asked,
    isSettled: boolean,
    usual: readonly { readonly personId: string | null }[],
  ): Promise<string[]> {
    if (isSettled || !Said.of(question).says(/\bavec\b/)) return []
    const person = known.people.find(({ id }) => id === details.personId)
    const isShared = usual.some(({ personId }) => personId === person?.id)
    return person && !isShared && (await this.people.isOn())
      ? [`Partager avec ${person.name}`]
      : []
  }
}

/** What is noted somewhere else, or not yet. */
function notHere(
  { details, known, today }: Asked,
  said: Said,
): Reply | undefined {
  const category = known.categories.find(({ id }) => id === details.categoryId)
  if (category?.kind === 'transfer' || said.says(MOVES))
    return reply('text', 'Touchez + en bas de l’écran pour l’ajouter.')
  if (details.period === null && isToCome(said, today))
    return reply('text', 'Une opération se note une fois payée.')
  return undefined
}
