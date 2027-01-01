import { Injectable } from '@nestjs/common'
import { ASSISTANT_STARTERS } from '@capi/shared/ask-capi'
import { SEARCH_PAGES } from '@capi/shared/search-pages'
import { foldForMatch } from '#/common/fold-for-match'
import type { IntentId } from '../intents'
import { readName } from '../reading/names'
import {
  type Answer,
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
} from './answer'
import { CarsAnswers } from './cars.answers'
import { DocumentsAnswers } from './documents.answers'
import { CancellationDrafts } from '../drafts/cancellation.drafts'
import { EnvelopeDrafts } from '../drafts/envelope.drafts'
import { FilingDrafts } from '../drafts/filing.drafts'
import { BudgetDrafts } from '../drafts/budget.drafts'
import { OperationDrafts } from '../drafts/operation.drafts'
import { RepaymentDrafts } from '../drafts/repayment.drafts'
import { ShareDrafts } from '../drafts/share.drafts'
import { TripDrafts } from '../drafts/trip.drafts'
import { ValueDrafts } from '../drafts/value.drafts'
import { HoldingsAnswers } from './holdings.answers'
import { OverviewAnswers } from './overview.answers'
import { PAGE_ANSWERS } from './page.answers'
import { PayslipsAnswers } from './payslips.answers'
import { PlanAnswers } from './plan.answers'
import { ReviewAnswers } from './review.answers'
import { SpendingAnswers } from './spending.answers'
import { TripsAnswers } from './trips.answers'
import { WorthAnswers } from './worth.answers'

/** Every answer the assistant has, by request. */
@Injectable()
export class AnswerBook {
  constructor(
    private readonly spending: SpendingAnswers,
    private readonly plan: PlanAnswers,
    private readonly worth: WorthAnswers,
    private readonly review: ReviewAnswers,
    private readonly holdings: HoldingsAnswers,
    private readonly payslips: PayslipsAnswers,
    private readonly documents: DocumentsAnswers,
    private readonly trips: TripsAnswers,
    private readonly cars: CarsAnswers,
    private readonly overview: OverviewAnswers,
    private readonly budgetDrafts: BudgetDrafts,
    private readonly envelopeDrafts: EnvelopeDrafts,
    private readonly operationDrafts: OperationDrafts,
    private readonly shareDrafts: ShareDrafts,
    private readonly repaymentDrafts: RepaymentDrafts,
    private readonly cancellationDrafts: CancellationDrafts,
    private readonly filingDrafts: FilingDrafts,
    private readonly tripDrafts: TripDrafts,
    private readonly valueDrafts: ValueDrafts,
  ) {}

  answer(intent: IntentId, asked: Asked): Promise<Reply> {
    const answers: Answers = {
      ...this.spending.answers,
      ...this.plan.answers,
      ...this.worth.answers,
      ...this.review.answers,
      ...this.holdings.answers,
      ...this.payslips.answers,
      ...this.documents.answers,
      ...this.trips.answers,
      ...this.cars.answers,
      ...this.overview.answers,
      ...this.budgetDrafts.answers,
      ...this.envelopeDrafts.answers,
      ...this.operationDrafts.answers,
      ...this.shareDrafts.answers,
      ...this.repaymentDrafts.answers,
      ...this.cancellationDrafts.answers,
      ...this.filingDrafts.answers,
      ...this.tripDrafts.answers,
      ...this.valueDrafts.answers,
      ...TALK,
    }
    return (answers[intent] ?? pageAnswer(intent))(asked)
  }
}

const TALK: Answers = {
  open_page: ({ question }) => Promise.resolve(openPage(question)),
  ask_claude: () =>
    Promise.resolve(
      reply('claude', 'Ça, c’est pour une IA comme Claude.', {
        link: linkTo('/assistants'),
      }),
    ),
  help: () =>
    Promise.resolve(
      reply('text', 'Demandez avec vos mots, par exemple :', {
        followUps: [...ASSISTANT_STARTERS],
      }),
    ),
  out_of_scope: () =>
    Promise.resolve(
      reply('text', 'Je ne parle que de votre argent dans Capi.', {
        followUps: [...ASSISTANT_STARTERS],
      }),
    ),
}

const PAGES = SEARCH_PAGES.map(({ path, name, also }) => ({
  id: path,
  name,
  also,
}))

/** « Comment j’ajoute un compte », « où je change la langue »: none is named. */
const PAGES_MEANT: readonly [RegExp, string][] = [
  [/\b(?:ajout|cre)\w+ (?:un|mon) (?:\w+ )?compte\b/, '/accounts'],
  [
    /\b(?:regl|chang|modifi|activ|desactiv|configur|parametr)\w*\b/,
    '/settings',
  ],
]

function pageMeant(question: string) {
  const text = foldForMatch(question)
  const path = PAGES_MEANT.find(([words]) => words.test(text))?.[1]
  return PAGES.find(({ id }) => id === path) ?? null
}

function openPage(question: string): Reply {
  // « Comment j’invite un ami »: only the owner does, on the admin site.
  if (/\binvit/.test(foldForMatch(question)))
    return reply('text', 'Les invitations se font depuis l’administration.')
  const page = readName(question, PAGES) ?? pageMeant(question)
  return page
    ? reply('text', page.name, {
        thing: { kind: 'page', id: page.id },
        link: linkTo(page.id),
      })
    : reply('text', 'Quelle page ?')
}

function pageAnswer(intent: IntentId): Answer {
  const { says, page } = PAGE_ANSWERS[intent] ?? {
    says: 'Je ne sais pas encore.',
  }
  return () =>
    Promise.resolve(
      reply('text', says, {
        thing: page ? { kind: 'page', id: page } : null,
        link: page ? linkTo(page) : null,
      }),
    )
}
