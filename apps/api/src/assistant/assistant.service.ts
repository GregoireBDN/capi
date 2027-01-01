import { Injectable } from '@nestjs/common'
import { ASSISTANT_STARTERS } from '@capi/shared/ask-capi'
import {
  moduleOfAccountType,
  moduleOfPath,
  MODULES,
  type ModuleId,
} from '@capi/shared/modules'
import { parisToday } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import {
  ownClosedModules,
  ownModuleIsOn,
} from '#/database/request-scope/module-switches'
import { type Asked, linkTo, reply, type Reply } from './answers/answer'
import { AnswerBook } from './answers/answer-book'
import { drawnPeriod } from './answers/over-months'
import { DRAFT_INTENTS } from './drafts/draft'
import { completed } from './drafts/completed'
import type { AskAssistantDto } from './dto/ask.dto'
import type { AssistantReplyDto } from './dto/reply.dto'
import type { AssistantSubjectDto } from './dto/subject.dto'
import { intentOf, type IntentId } from './intents'
import { readKnownNames } from './known-names'
import { NOTHING_READ, readAgain } from './read-again'
import type { QuestionDetails } from './reading/details'
import { ownKey } from './reading/own-words'
import { readQuestion, type Reading } from './reading/read'
import type { ReadDocuments } from './session-documents'
import { CHOICE_LABELS } from './wording'

/** « Non, en loisirs »: corrects what is prepared, no shop called « Non ». */
const NO = /^non[, ]+(?=\S)/i

/**
 * The assistant (#1667): reads a question, then hands it to the answer of
 * its request. It writes no sentence of its own and computes no figure: each
 * answer asks the service its page uses. Nothing of a question is stored
 * nor logged.
 */
@Injectable()
export class AssistantService {
  constructor(
    private readonly database: DatabaseService,
    private readonly book: AnswerBook,
  ) {}

  async ask(
    { question, intent: chosen, previous, instead, draft }: AskAssistantDto,
    now: Date = new Date(),
    readDocuments: ReadDocuments = CLOSED,
  ): Promise<AssistantReplyDto> {
    const today = parisToday(now)
    const known = await readKnownNames(this.database.db)
    const heard = readQuestion(draft ? question.replace(NO, '') : question, {
      known,
      today,
      previous,
      chosen,
    })
    const going =
      draft && !chosen
        ? completed(question, draft, { heard, known, today })
        : null
    if (going === 'dropped')
      return {
        ...reply('text', 'D’accord, rien n’est enregistré.'),
        about: null,
        read: NOTHING_READ,
      }
    const intent = going ? DRAFT_INTENTS[going.kind] : heard.intent
    if (intent === null)
      return {
        ...(await this.unsure(heard)),
        about: null,
        read: NOTHING_READ,
      }
    const others =
      heard.confidence === 'likely' && !going
        ? offered(heard, await this.closed()).filter(
            (choice) => choice.intent !== intent,
          )
        : []

    const said = changed(heard.details, instead)
    const drawn = drawnPeriod(intent, question, { period: said.period, today })
    // Kept in what the answer was about: « Et en restaurants ? » draws too.
    const details = drawn ? { ...said, period: drawn } : said
    const answered = await this.answer(intent, {
      question,
      details,
      known,
      today,
      now,
      broad: heard.broad,
      drawn: drawn !== null,
      readDocuments,
      draft: going,
    })
    return {
      ...answered,
      choices: others,
      about: subject(intent, details),
      // « Lisbonne » is the name to give, not a word to learn.
      read: answered.draft
        ? NOTHING_READ
        : readAgain(
            { ...heard.said, unknown: toLearn(heard, answered) },
            { intent, details, known, today },
          ),
    }
  }

  /** A switched-off module says so instead of answering (ADR 0013). */
  private async answer(intent: IntentId, asked: Asked): Promise<Reply> {
    const closed = await this.closed()
    const modules = [
      intentOf(intent).module,
      moduleOfAccountType(asked.details.accountType ?? ''),
    ]
    if (modules.some((module) => module && closed.includes(module)))
      return reply('text', 'Capi ne suit pas encore ça.')
    const off = await this.switchedOff(intentOf(intent).module)
    if (off) return notShown(off)
    const answered = await this.book.answer(intent, asked)
    // « Un budget pour Lisbonne » is prepared as an envelope.
    const prepares = answered.draft && DRAFT_INTENTS[answered.draft.kind]
    const without =
      prepares && (await this.switchedOff(intentOf(prepares).module))
    if (without) return notShown(without)
    const page = answered.link && moduleOfPath(answered.link.page)
    return page && (await this.switchedOff(page))
      ? { ...answered, link: null }
      : answered
  }

  /**
   * Better three choices than a wrong figure, and the user's own Claude for
   * what is none of them.
   */
  private async unsure(heard: Reading): Promise<Reply> {
    const known = offered(heard, await this.closed()).filter(
      ({ intent }) => intent !== ASK_CLAUDE,
    )
    const off = await this.switchedOff(intentOf(ASK_CLAUDE).module)
    const choices = off
      ? known
      : [...known, { intent: ASK_CLAUDE, label: CHOICE_LABELS[ASK_CLAUDE]! }]
    if (known.length > 0)
      return reply('choices', 'Vous parlez de :', { choices })
    return reply(off ? 'text' : 'choices', 'Je n’ai pas compris.', {
      choices,
      followUps: [...ASSISTANT_STARTERS],
    })
  }

  /** What is not open to this account yet: as if Capi did not have it. */
  private closed(): Promise<readonly ModuleId[]> {
    return ownClosedModules(this.database.db)
  }

  private async switchedOff(module?: ModuleId): Promise<ModuleId | null> {
    if (!module) return null
    return (await ownModuleIsOn(this.database.db, module)) ? null : module
  }
}

const notShown = (module: ModuleId): Reply =>
  reply('text', `« ${MODULES[module].label} » n’est pas affiché.`, {
    link: linkTo('/settings/modules'),
  })

/** Without a session, no vault. */
const CLOSED: ReadDocuments = () => Promise.resolve(null)

const ASK_CLAUDE: IntentId = 'ask_claude'

/** « Ma carte resto », once another account is tapped in its place. */
const changed = (
  details: QuestionDetails,
  { account, period }: NonNullable<AskAssistantDto['instead']> = {},
): QuestionDetails => ({
  ...details,
  accountId: account ? account.accountId : details.accountId,
  accountType: account ? account.accountType : details.accountType,
  period: period ?? details.period,
})

/** What the next question goes on from: neither the sum nor the other days. */
function subject(
  intent: IntentId,
  { amount: _amount, against: _against, ...details }: QuestionDetails,
): AssistantSubjectDto {
  return { intent, ...details }
}

/** Found by the label of an operation, a word needs no other meaning. */
function toLearn({ said, details }: Reading, answered: Reply): string | null {
  const word = ownKey(said.unknown ?? '')
  if (!word) return null
  const found = answered.amountCents !== null || answered.words !== null
  const lookedFor = [details, ...details.others].some(({ sought }) =>
    foldForMatch(sought ?? '').includes(word),
  )
  return found && lookedFor ? null : said.unknown
}

function offered(
  { choices }: Reading,
  closed: readonly ModuleId[],
): Reply['choices'] {
  return choices.flatMap((intent) => {
    const { module } = intentOf(intent)
    if (module && closed.includes(module)) return []
    const label = CHOICE_LABELS[intent]
    return label ? [{ intent, label }] : []
  })
}
