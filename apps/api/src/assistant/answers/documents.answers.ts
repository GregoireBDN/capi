import { formatSize, KIND_NAMES, MONTH_NAMES } from '@capi/shared/documents'
import { Injectable } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import type { DocumentKind } from '#/database/schema'
import { DocumentsService, type DocumentView } from '#/documents'
import { merchantTotals } from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import { sameWord, wordsOf } from '../reading/names'
import { isAside } from '../reading/sought'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { countWords } from './number-words'
import { periodWords } from './period-words'

const PAGE: Partial<Reply> = {
  thing: { kind: 'page', id: '/documents' },
  link: linkTo('/documents'),
}

/** The folder a question names. */
const FOLDERS: readonly (readonly [DocumentKind, RegExp])[] = [
  ['bank_statement', /\breleves?\b/],
  [
    'payslip',
    /\b(?:bulletins?|(?:fiches?|feuilles?) de (?:paie|paye|salaire))\b/,
  ],
  ['receipt', /\b(?:justificatifs?|tickets? de caisse)\b/],
  ['cancellation', /\bresiliations?\b/],
]

/** A paper in general: no title says it. */
const ANY_PAPER =
  /^(?:documents?|papiers?|justificatifs?|releves?|bulletins?|fiches?|coffre|pdf|fichiers?|bancaires?|banques?|garde|important\w*|encore|ajoute\w*|gardes?|20\d\d)$/

/** The user's papers (#1713): by their name when the vault is open. */
@Injectable()
export class DocumentsAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly documents: DocumentsService,
  ) {}

  readonly answers: Answers = { documents: (asked) => this.asked(asked) }

  private async asked(asked: Asked): Promise<Reply> {
    const { details, question } = asked
    const usage = await this.documents.usage()
    if (usage.count === 0) return reply('text', 'Pas encore de document.', PAGE)
    const words = foldForMatch(question)
    if (ROOM.test(words)) return roomLeft(usage)
    const folder = FOLDERS.find(([, says]) => says.test(words))?.[0] ?? null
    if (details.measure === 'count' && !folder && !details.period)
      return reply('figure', 'Documents', {
        ...PAGE,
        words: countWords(usage.count, 'document'),
        caption: 'dans votre coffre',
      })
    const sought = soughtIn(asked)
    const all = await asked.readDocuments()
    if (!all)
      return reply('text', 'Ouvrez le coffre, puis redemandez-moi.', {
        ...PAGE,
        followUps: inOperations(sought),
      })
    const among = all.filter(
      (one) =>
        (!folder || one.kind === folder) &&
        (!details.accountId || one.accountId === details.accountId) &&
        (!details.period || isOf(one, details.period)),
    )
    const found =
      sought.length === 0
        ? [...among]
        : named(among, sought, await this.shopsOf(asked))
    // The list is the newest first: « mon dernier relevé » is one of them.
    if (LAST_ONE.test(words)) found.splice(1)
    return this.told(asked, { found, folder, sought })
  }

  /** « Électricité »: a paper of EDF says EDF. */
  private async shopsOf({ details }: Asked): Promise<string[]> {
    const { categoryId } = details
    if (!categoryId) return []
    const shops = await merchantTotals(this.database.db, { categoryId })
    return shops.flatMap(({ name }) => wordsOf(name)).filter(isLong)
  }

  private told(
    { details: { period }, today }: Asked,
    { found, folder, sought }: Found,
  ): Reply {
    const title = folder ? KIND_NAMES[folder].many : 'Documents'
    const when = period ? ` ${periodWords(period, today)}` : ''
    if (found.length === 0)
      return reply(
        'text',
        sought.length > 0
          ? `Aucun document ne s’appelle « ${sought.join(' ')} »${when}.`
          : `Rien dans « ${title} »${when}.`,
        { ...PAGE, followUps: inOperations(sought) },
      )
    return reply('figure', title, {
      ...PAGE,
      caption: `${countWords(found.length, 'document')}${when}`,
      rows: found.slice(0, ROWS_SHOWN).map(documentRow),
    })
  }
}

interface Found {
  readonly found: readonly DocumentView[]
  readonly folder: DocumentKind | null
  readonly sought: readonly string[]
}

const isLong = (word: string) => word.length > 2

const LAST_ONE = /\bdernier(?:e)?\b(?! (?:mois|an|annee))/

/** « Combien de place il me reste ». */
const ROOM = /\bplace\b/

const roomLeft = (usage: { usedBytes: number; quotaBytes: number }) =>
  reply('figure', 'Documents', {
    ...PAGE,
    words: formatSize(usage.quotaBytes - usage.usedBytes),
    caption: 'encore libres dans votre coffre',
  })

/** « Contrat EDF » is a title, « EDF » a payment. */
function inOperations(sought: readonly string[]): string[] {
  const paid = sought.filter((word) => !PAPER_NAMES.test(foldForMatch(word)))
  return paid.length > 0
    ? [`Cherche « ${paid.join(' ')} » dans mes opérations`]
    : []
}

const filedOn = ({ createdAt }: DocumentView) => parisToday(createdAt)

/** A statement is of its month, a paper of the one its title says. */
function isOf(document: DocumentView, { from, to }: Days): boolean {
  const { periodStart, periodEnd, title } = document
  if (periodStart ?? periodEnd)
    return (
      (periodStart ?? periodEnd)! <= to && (periodEnd ?? periodStart)! >= from
    )
  const said = foldForMatch(title)
  const year = from.slice(0, 4)
  const month = foldForMatch(MONTH_NAMES[Number(from.slice(5, 7)) - 1])
  const oneMonth = from.slice(0, 7) === to.slice(0, 7)
  const names = oneMonth ? said.includes(month) : said.includes(year)
  const other = MONTH_NAMES.some((name) => said.includes(foldForMatch(name)))
  if (names || (oneMonth && other)) return names
  const filed = filedOn(document)
  return filed >= from && filed <= to
}

interface Days {
  readonly from: string
  readonly to: string
}

/** The words a title may hold: « facture », « électricité ». */
function soughtIn({ question, details, known }: Asked): string[] {
  const account = known.accounts.find(({ id }) => id === details.accountId)
  const ofAccount = account ? wordsOf(account.name) : []
  return question.split(/[\s,;:!?().«»"’']+/).filter((word) => {
    const folded = foldForMatch(word)
    return (
      isLong(folded) &&
      !ANY_PAPER.test(folded) &&
      !ofAccount.some((one) => sameWord(folded, one)) &&
      (!isAside(folded) || PAPER_WORDS.test(folded))
    )
  })
}

/** Said of any expense elsewhere, a title here. */
const PAPER_WORDS = /^factures?$/

/** What a paper is, whoever it is from: « contrat », « attestation ». */
const PAPER_NAMES =
  /^(?:factures?|contrats?|garanties?|attestations?|quittances?|certificats?|avis|devis|bail|cartes?|tickets?)$/

/** The titles that say the most of the words, one of them at least. */
function named(
  documents: readonly DocumentView[],
  sought: readonly string[],
  shops: readonly string[],
): DocumentView[] {
  const said = sought.flatMap(wordsOf)
  const own = said.filter((word) => !PAPER_NAMES.test(word))
  const scored = documents.map((document) => {
    const title = wordsOf(document.title)
    const says = (word: string) => title.some((one) => sameWord(word, one))
    const names = own.filter(says).length + (shops.some(says) ? 1 : 0)
    return {
      document,
      names,
      score: names * MORE + said.filter(says).length,
    }
  })
  const best = Math.max(...scored.map(({ score }) => score), 1)
  return scored
    .filter(({ names, score }) => score === best && (names > 0 || !own.length))
    .map(({ document }) => document)
}

/** « Contrat EDF »: a paper of EDF before any contract. */
const MORE = 10

const documentRow = (document: DocumentView): AssistantRowDto => ({
  kind: 'document',
  id: document.id,
  name: document.title || KIND_NAMES[document.kind].one,
  amountCents: null,
  date: document.periodEnd ?? filedOn(document),
})
