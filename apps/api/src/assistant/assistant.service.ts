import { Injectable } from '@nestjs/common'
import { ASSISTANT_STARTERS } from '@capi/shared/ask-capi'
import { MODULES, moduleOfPath, type ModuleId } from '@capi/shared/modules'
import { parisToday } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { DatabaseService } from '#/database/database.service'
import { ownModuleIsOn } from '#/database/request-scope/module-switches'
import { type Asked, linkTo, reply, type Reply } from './answers/answer'
import { AnswerBook } from './answers/answer-book'
import { drawnPeriod } from './answers/over-months'
import type { AskAssistantDto } from './dto/ask.dto'
import type { AssistantReplyDto } from './dto/reply.dto'
import type { AssistantSubjectDto } from './dto/subject.dto'
import { intentOf, type IntentId } from './intents'
import { readKnownNames } from './known-names'
import { type QuestionDetails, readDetails } from './reading/details'
import { recogniseByWords, type Recognised } from './recognise'
import { CHOICE_LABELS } from './wording'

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
    { question, intent: chosen, previous }: AskAssistantDto,
    now: Date = new Date(),
  ): Promise<AssistantReplyDto> {
    const today = parisToday(now)
    const known = await readKnownNames(this.database.db)
    const read = readDetails(question, known, today)
    const heard = recogniseByWords(question)
    const following =
      !chosen && continues(question, heard) ? previous : undefined
    const intent =
      chosen ??
      following?.intent ??
      (heard.confidence === 'lost' ? null : heard.intent)
    if (intent === null || intent === 'follow_up')
      return { ...(await this.unsure(heard)), about: null }
    const others =
      !chosen && !following && heard.confidence === 'likely'
        ? offered(heard).filter((choice) => choice.intent !== intent)
        : []

    const said = following ? carryOn(read, following) : read
    const drawn = drawnPeriod(intent, question, { period: said.period, today })
    // Kept in what the answer was about: « Et en restaurants ? » draws too.
    const details = drawn ? { ...said, period: drawn } : said
    const answered = await this.answer(intent, {
      question,
      details,
      known,
      today,
      now,
      drawn: drawn !== null,
    })
    return { ...answered, choices: others, about: subject(intent, details) }
  }

  /** A switched-off module says so instead of answering (ADR 0013). */
  private async answer(intent: IntentId, asked: Asked): Promise<Reply> {
    const off = await this.switchedOff(intentOf(intent).module)
    if (off)
      return reply('text', `« ${MODULES[off].label} » n’est pas affiché.`, {
        link: linkTo('/settings/modules'),
      })
    const answered = await this.book.answer(intent, asked)
    const page = answered.link && moduleOfPath(answered.link.page)
    return page && (await this.switchedOff(page))
      ? { ...answered, link: null }
      : answered
  }

  /**
   * Better three choices than a wrong figure, and the user's own Claude for
   * what is none of them.
   */
  private async unsure(heard: Recognised): Promise<Reply> {
    const known = offered(heard).filter(({ intent }) => intent !== ASK_CLAUDE)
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

  private async switchedOff(module?: ModuleId): Promise<ModuleId | null> {
    if (!module) return null
    return (await ownModuleIsOn(this.database.db, module)) ? null : module
  }
}

const ASK_CLAUDE: IntentId = 'ask_claude'

/** « Et en novembre ? »: the same request, with what the question changes. */
function continues(question: string, heard: Recognised): boolean {
  if (heard.confidence === 'sure') return heard.intent === 'follow_up'
  return heard.intent === 'follow_up' || /^et\b/.test(foldForMatch(question))
}

/** What the new question says, over what the previous one was about. */
function carryOn(
  read: QuestionDetails,
  previous: AssistantSubjectDto,
): QuestionDetails {
  // « Et les restos ? » changes the subject, « Et en novembre ? » the days.
  const about = read.categoryId || read.accountId || read.sought
  const { categoryId, accountId, sought } = about ? read : previous
  return {
    ...read,
    categoryId,
    accountId,
    sought,
    personId: read.personId ?? previous.personId,
    envelopeId: read.envelopeId ?? previous.envelopeId,
    period: read.period ?? previous.period,
  }
}

function subject(
  intent: IntentId,
  details: QuestionDetails,
): AssistantSubjectDto {
  const { categoryId, accountId, personId, envelopeId, sought, period } =
    details
  return {
    intent,
    categoryId,
    accountId,
    personId,
    envelopeId,
    sought,
    period,
  }
}

function offered({ choices }: Recognised): Reply['choices'] {
  return choices.flatMap((intent) => {
    const label = CHOICE_LABELS[intent]
    return label ? [{ intent, label }] : []
  })
}
