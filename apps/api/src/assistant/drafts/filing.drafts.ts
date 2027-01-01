import { Injectable } from '@nestjs/common'
import {
  ManualTransactionsService,
  type TransactionDto,
  TransactionsService,
} from '#/transactions'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
} from '../answers/answer'
import { operationRow } from '../answers/scope'
import { readPeriods, readWords } from '../reading/details'
import type { NamedCategory } from '../reading/details'
import { type Draft, newDraft } from './draft'
import { whichCategory } from './new-entry'
import { prepared } from './prepared'
import { Said } from './said'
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

/** What comes before the category: « en loisirs », « c’est du resto ». */
const BEFORE_IT =
  /\b(?:dans|en|vers|comme|a la categorie|la categorie|c (?:est|etait)(?: pour)?(?: du| de la| de l| des| un| une)?)\b/g
/** What a rule does, for all of them and the next ones. */
const ALWAYS =
  /\b(?:regles?|toujours|automatiquement|a chaque fois|chaque|tou(?:te)?s (?:les|mes)|tout ce qui)\b/
const CATEGORIES =
  /\b(?:cree\w*|ajout\w+|nouvelle|supprim\w+|renomm\w+|modifi\w+)\b.*\bcategorie\b/
/** Done in the operation, and not its category. */
const OTHERWISE =
  /\b(?:tags?|etiquettes?|renomm\w+|decoup\w+|separ\w+|exceptionnel\w*|entre mes comptes)\b/
const LAST = /\bdernier(?:e|es|s)?\b/

/** The operation a sentence speaks of, and where it goes. */
interface Filed {
  readonly operation: Asked
  readonly categoryId: string | null
}

/**
 * An operation filed in a category, prepared from a sentence (#1936): « mets
 * Amazon d’hier en loisirs ». The user saves it, as the operation does.
 */
@Injectable()
export class FilingDrafts {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly manual: ManualTransactionsService,
  ) {}

  readonly answers: Answers = { categorize: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    if (asked.draft) return this.goingOn(asked.draft, asked)
    const said = Said.of(asked.question)
    const elsewhere = notHere(said)
    if (elsewhere) return elsewhere
    const { operation, categoryId } = read(asked)
    const draft = newDraft('filing', { categoryId })
    const isNamed = saysWhich(operation) || said.says(LAST)
    // « Classe mes opérations »: nothing says which, nor where.
    if (!isNamed && categoryId === null)
      return reply('text', 'Les opérations à classer sont ici.', {
        thing: { kind: 'page', id: '/todo' },
        link: linkTo('/todo'),
      })
    return this.whichOne(draft, operation, isNamed)
  }

  private async goingOn(draft: Draft, asked: Asked): Promise<Reply> {
    if (!draft.transactionId) {
      const tapped = tappedOf(asked, await this.newest(draft, asked))
      if (tapped) return this.withOne(draft, asked, [tapped])
      const { operation } = read(asked)
      return this.whichOne(draft, operation, saysWhich(operation))
    }
    const item = await this.transactions
      .findOne(draft.transactionId)
      .catch(() => null)
    return item && isWhole(item)
      ? this.withOne(draft, asked, [item])
      : this.ask(draft, asked, true)
  }

  private async whichOne(
    draft: Draft,
    operation: Asked,
    isNamed: boolean,
  ): Promise<Reply> {
    if (!isNamed) return this.ask(draft, operation, false)
    const { amount } = operation.details
    const { items } = await this.transactions.list({
      ...narrowed(operation),
      minAmountCents: amount ?? undefined,
      maxAmountCents: amount ?? undefined,
      limit: AMONG,
    })
    const found = fitting(draft, operation, items)
    const left = found.filter(
      ({ categoryId }) => categoryId !== draft.categoryId,
    )
    if (left.length > 0) return this.withOne(draft, operation, left)
    const filed = found.at(0)
    const category = categoryOf(draft, operation)
    return filed && category
      ? reply('text', `C’est déjà dans ${category.name}.`, {
          thing: { kind: 'category', id: category.id },
          rows: [operationRow(filed)],
          link: linkTo('/transactions'),
        })
      : this.ask(draft, operation, true)
  }

  private async newest(draft: Draft, asked: Asked): Promise<TransactionDto[]> {
    const { items } = await this.transactions.list({ limit: AMONG })
    return fitting(draft, asked, items).filter(
      ({ categoryId }) => categoryId !== draft.categoryId,
    )
  }

  private async ask(
    draft: Draft,
    asked: Asked,
    isNamed: boolean,
  ): Promise<Reply> {
    const recent = (await this.newest(draft, asked)).slice(0, OFFERED)
    if (recent.length === 0)
      return reply('text', 'Aucune opération à classer.', {
        link: linkTo('/transactions'),
      })
    return reply(
      'text',
      isNamed ? 'Je ne la trouve pas. Laquelle ?' : 'Quelle opération ?',
      {
        draft: { ...draft, transactionId: null, asks: 'operation' },
        rows: recent.map(operationRow),
        followUps: recent.map((item) => pillOf(item, asked.today)),
      },
    )
  }

  private async withOne(
    draft: Draft,
    asked: Asked,
    [item, ...others]: readonly TransactionDto[],
  ): Promise<Reply> {
    const going: Draft = {
      ...draft,
      transactionId: item.id,
      isMoneyIn: item.amountCents > 0,
    }
    const category = categoryOf(draft, asked)
    if (!category)
      return {
        ...(await whichCategory(
          this.manual,
          { ...going, categoryId: item.categoryId },
          asked,
        )),
        rows: [operationRow(item)],
      }
    return reply('text', nameOf(item), {
      thing: { kind: 'category', id: category.id },
      draft: { ...going, asks: null },
      // For an app of before the card (#1675): the page where it is done.
      link: linkTo('/transactions'),
      followUps: others
        .slice(0, OTHERS)
        .map((other) => `Plutôt ${pillOf(other, asked.today)}`),
      prepared: prepared({
        kind: 'filing',
        name: nameOf(item),
        transactionId: item.id,
        categoryId: category.id,
        categoryName: category.name,
        beforeName: categoryOf(item, asked)?.name ?? null,
        amountCents: Math.abs(item.amountCents) || null,
        isMoneyIn: item.amountCents > 0,
        date: item.bookingDate,
      }),
    })
  }
}

const categoryOf = (
  { categoryId }: Pick<Draft, 'categoryId'>,
  { known }: Asked,
): NamedCategory | undefined =>
  known.categories.find(({ id }) => id === categoryId)

/**
 * Those that may go there: an expense where expenses go. Money in goes there
 * too when it is all there is: a refund is filed with what it pays back.
 */
function fitting(
  draft: Draft,
  asked: Asked,
  items: readonly TransactionDto[],
): TransactionDto[] {
  const kind = categoryOf(draft, asked)?.kind
  const all = items.filter((item) => isWhole(item) && item.kind !== 'transfer')
  if (!kind) return all
  const own = all.filter(({ amountCents }) =>
    kind === 'income' ? amountCents > 0 : amountCents < 0,
  )
  return own.length > 0 || kind === 'income' ? own : all
}

/** Cut at the last words that name a category: what is before is the rest. */
function read(asked: Asked): Filed {
  const { question, known, today } = asked
  const said = Said.of(question)
  const cuts = [...said.plain.matchAll(BEFORE_IT)].reverse()
  for (const { 0: words, index } of cuts) {
    const tail = said.text.slice(index + words.length)
    const { categoryId } = readWords(tail, known, today)
    if (categoryId)
      return {
        operation: { ...asked, ...readAlone(said.text.slice(0, index), asked) },
        categoryId,
      }
  }
  return {
    operation: { ...asked, ...readAlone(question, asked) },
    categoryId: null,
  }
}

/** Some of its words, read without the others. */
function readAlone(
  question: string,
  { details, known, today }: Asked,
): Pick<Asked, 'question' | 'details'> {
  const words = readWords(question, known, today)
  return {
    question,
    details: {
      ...details,
      ...readPeriods(words, details, today),
      categoryId: words.categoryId,
      accountId: words.accountId,
      accountType: words.accountType,
      personId: words.personId,
      sought: words.sought,
      amount: words.amount,
    },
  }
}

const saysWhich = (operation: Asked): boolean => {
  const { categoryId, sought, accountId, period, amount } = operation.details
  return [categoryId, sought, accountId, period, amount].some(
    (one) => one !== null,
  )
}

function notHere(said: Said): Reply | undefined {
  if (said.says(CATEGORIES))
    return reply('text', 'Les catégories se gèrent ici.', {
      link: linkTo('/categories'),
    })
  if (said.says(ALWAYS))
    return reply('text', 'Pour toutes, il faut une règle.', {
      link: linkTo('/rules'),
    })
  return said.says(OTHERWISE)
    ? reply('text', 'Ça se fait dans l’opération.', {
        link: linkTo('/transactions'),
      })
    : undefined
}
