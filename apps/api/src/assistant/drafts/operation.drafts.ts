import { Injectable } from '@nestjs/common'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { accountsTable, TRANSACTIONAL_ACCOUNT_TYPES } from '#/database/schema'
import { ManualTransactionsService, TransactionsService } from '#/transactions'
import {
  type Answers,
  type Asked,
  capital,
  linkTo,
  reply,
  type Reply,
} from '../answers/answer'
import type { NamedCategory } from '../reading/details'
import { type Draft, newDraft } from './draft'
import { foldForMatch } from '#/common/fold-for-match'
import {
  isOwedByMe,
  isReceived,
  isSharing,
  isToCome,
  readFraction,
  readLabel,
} from './money-said'
import { prepared } from './prepared'
import { Said } from './said'
import { thingSaid } from './thing-said'
import { isReply, WithPerson } from './with-person'

/** Names offered when none was said. */
const OFFERED = 4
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
  ) {}

  readonly answers: Answers = {
    add_transaction: (asked) => this.prepare(asked),
  }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    if (!asked.draft) {
      const elsewhere = notHere(asked, said)
      if (elsewhere) return elsewhere
    }
    return this.nextOf(asked.draft ?? (await this.read(asked)), asked)
  }

  /** What the sentence says of it; also an expense to share, not noted yet. */
  async read(asked: Asked, rest: Partial<Draft> = {}): Promise<Draft> {
    const { question, details, known, today } = asked
    const said = Said.of(question)
    const category = known.categories.find(
      ({ id }) => id === details.categoryId,
    )
    const isMoneyIn = category?.kind === 'income' || isReceived(said)
    const isOfItsKind = category?.kind === (isMoneyIn ? 'income' : 'expense')
    const isShared = isSharing(said) && !isMoneyIn
    return newDraft('operation', {
      amountCents: details.amount,
      categoryId: isOfItsKind
        ? category.id
        : await this.usualCategory(thingSaid(asked), isMoneyIn),
      name: labelOf(asked, category),
      // « Mon livret », of several: the card names the one it takes.
      accountId:
        details.accountId ??
        known.accounts.find(({ type }) => type === details.accountType)?.id ??
        null,
      date: dayOf(asked, today),
      isMoneyIn,
      isShared,
      personId: isShared ? details.personId : null,
      partBps: isShared ? readFraction(said) : null,
      ...rest,
    })
  }

  /** Where the last one of that shop was filed. */
  private async usualCategory(
    shop: string | null,
    isMoneyIn: boolean,
  ): Promise<string | null> {
    if (!shop) return null
    const { items } = await this.transactions.list({
      q: shop,
      kind: isMoneyIn ? 'income' : 'expense',
      limit: 1,
    })
    return items.at(0)?.categoryId ?? null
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
    if (!category) return this.whichCategory(draft, asked)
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

  private async whichCategory(
    draft: Draft,
    { known, now }: Asked,
  ): Promise<Reply> {
    const kind = draft.isMoneyIn ? 'income' : 'expense'
    const { categoryIds } = await this.manual.suggestions(kind, now)
    const all = known.categories.filter((one) => one.kind === kind)
    const used = categoryIds.flatMap((id) => all.filter((one) => one.id === id))
    return reply('text', 'Dans quelle catégorie ?', {
      draft: { ...draft, categoryId: null, asks: 'category' },
      followUps: [...new Set([...used, ...all])]
        .slice(0, OFFERED)
        .map(({ name }) => name),
    })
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
    const part = isShared
      ? await this.people.partOf(draft, asked, { title, cents, thing })
      : null
    if (part && isReply(part)) return part
    const usual =
      part || isMoneyIn ? [] : await this.people.usual(category.id, cents, day)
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
        shares: part ? [part] : usual,
        isUsualShare: !part && usual.length > 0,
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
  if (isOwedByMe(said))
    return reply('text', 'Ça se note dans Remboursements.', {
      link: linkTo('/owed'),
    })
  const category = known.categories.find(({ id }) => id === details.categoryId)
  if (category?.kind === 'transfer' || said.says(MOVES))
    return reply('text', 'Touchez + en bas de l’écran pour l’ajouter.')
  if (details.period === null && isToCome(said, today))
    return reply('text', 'Une opération se note une fois payée.')
  return undefined
}

/** « 60 € de train pour Sam »: « Train ». */
const FOR_SOMEONE = /\bpour \S+$/i

/** What it is called, when that says more than its category. */
function labelOf(
  asked: Asked,
  category: NamedCategory | undefined,
): string | null {
  const sought = thingSaid(asked)
  const question = asked.details.personId
    ? asked.question.replace(FOR_SOMEONE, '')
    : asked.question
  const label = sought ? capital(sought) : readLabel(question)
  return label && foldForMatch(label) !== foldForMatch(category?.name ?? '')
    ? label
    : null
}

/** The day said, today without any; « en novembre » is asked again. */
function dayOf(
  { details: { period } }: Pick<Asked, 'details'>,
  today: string,
): string | null {
  if (!period) return today
  return period.unit === 'day' && period.from <= today ? period.from : null
}
