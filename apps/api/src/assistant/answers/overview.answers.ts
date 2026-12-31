import { Injectable } from '@nestjs/common'
import type { ModuleId } from '@capi/shared/modules'
import { DatabaseService } from '#/database/database.service'
import { ownModuleStates } from '#/database/request-scope/module-switches'
import type { AssistantRowDto } from '../dto/reply.dto'
import { type IntentId, intentOf } from '../intents'
import type { Answers, Asked, Reply } from './answer'
import { PlanAnswers } from './plan.answers'
import { SpendingAnswers } from './spending.answers'
import { WorthAnswers } from './worth.answers'

/** What is said under the money there is, in this order. */
const UNDER = [
  'spending',
  'budget',
  'forecast',
  'owed',
  'todo',
] as const satisfies readonly IntentId[]

/**
 * « Comment vont mes finances » (#1809): the money there is, then the other
 * answers in a line each, so that they always say the same.
 */
@Injectable()
export class OverviewAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly spending: SpendingAnswers,
    private readonly plan: PlanAnswers,
    private readonly worth: WorthAnswers,
  ) {}

  readonly answers: Answers = { overview: (asked) => this.asked(asked) }

  private async asked(asked: Asked): Promise<Reply> {
    const all: Answers = {
      ...this.spending.answers,
      ...this.plan.answers,
      ...this.worth.answers,
    }
    const modules = await ownModuleStates(this.database.db)
    const isOn = (module?: ModuleId) => !module || modules[module]
    const [money, ...lines] = await Promise.all([
      all.balances!(asked),
      ...UNDER.filter((intent) => isOn(intentOf(intent).module)).map(
        async (intent) => lineOf(intent, await all[intent]!(asked)),
      ),
    ])
    // No account yet: how to start, and nothing else.
    if (money.amountCents === null) return money
    return {
      ...money,
      rows: lines.flat(),
      // What only the user's own Claude can say.
      followUps: isOn(intentOf('ask_claude').module)
        ? ['Analyse mes finances']
        : [],
    }
  }
}

type Under = (typeof UNDER)[number]

/** Short enough for a line on a phone. */
const NAMES: Partial<Record<Under, string>> = {
  spending: 'Dépensé',
  owed: 'On vous doit',
}

/** The second line of each: the month is said once, by the expenses. */
const DETAILS: Record<Under, (caption: string) => string | undefined> = {
  spending: (caption) => caption.replace('dépensés ', ''),
  budget: (caption) => caption.replace(/ en .*$/, ''),
  forecast: (caption) => caption.replace(/,? le .*$/, ''),
  owed: () => undefined,
  todo: () => undefined,
}

/** An answer in one line, that opens what it opens; without one, nothing. */
function lineOf(
  intent: Under,
  { title, caption, amountCents, wholeEuros, link }: Reply,
): AssistantRowDto[] {
  const says = intent === 'todo' ? link : amountCents
  // The forecast has no page: its line says it, and opens nothing.
  if (!says || !(link || intent === 'forecast')) return []
  return [
    {
      kind: link ? 'page' : 'fact',
      id: link?.page ?? intent,
      name: NAMES[intent] ?? title.replace(/\.$/, ''),
      amountCents,
      wholeEuros,
      date: null,
      detail: caption ? DETAILS[intent](caption) : undefined,
    },
  ]
}
