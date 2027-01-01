import { Injectable } from '@nestjs/common'
import { BudgetsService } from '#/budgets'
import { monthOf } from '#/common/calendar'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
} from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import { isAsUsual } from './completed'
import { type Draft, DRAFT_AMOUNT_MAX_CENTS, newDraft } from './draft'
import { takeStart } from './due'
import { prepared } from './prepared'
import { EnvelopeDrafts } from './envelope.drafts'
import { isTrip, readEnvelopeName } from './envelope-name'
import { Said, takeAmount } from './said'

/** Full months averaged, as « Proposer les objectifs » does. */
const USUAL_MONTHS = 3
/** Names offered when none was said. */
const OFFERED = 4

/** What is not prepared here: a budget is never ended by the assistant. */
const ELSEWHERE: readonly [RegExp, string][] = [
  [
    /\b(?:enlev\w+|supprim\w+|retir\w+|arret\w+|efface\w*)\b/,
    'Ça se supprime dans Budget.',
  ],
  [
    /\bpropos\w+|\b(?:mes|des|les) budgets\b|\bajust\w+\b(?!.*\d)/,
    'Budget en propose, catégorie par catégorie.',
  ],
  [/\bsur l accueil\b/, 'Ça se choisit dans Budget.'],
]

const LESS = /\b(?:baiss\w+|dimin\w+|redui\w+)\b|\bde moins\b/
const MORE = /\b(?:augment\w+|mont(?:e|er|ez)|rajout\w+)\b|\bde plus\b/
/** « De 50 € », « 50 € de plus »; but « à 50 € » is the amount itself. */
const BY = /\bde (?:\d|\w+ euros?\b|(?:\w+ )+euros?\b)|\bde (?:plus|moins)\b/
const TO = /\ba \d/

/** « Baisse de 50 € »: from the one in effect; null without any. */
function amountFrom(said: Said, cents: number | null, before: number | null) {
  const way = said.says(LESS) ? -1 : said.says(MORE) ? 1 : 0
  if (cents === null || way === 0 || !said.says(BY) || said.says(TO))
    return cents
  const after = before === null ? 0 : before + way * cents
  return after > 0 && after <= DRAFT_AMOUNT_MAX_CENTS ? after : null
}

/** What a category has, in the month the budget starts. */
interface InEffect {
  readonly category: {
    readonly id: string
    readonly name: string
    readonly isIncome: boolean
  }
  readonly month: string
  readonly beforeCents: number | null
  readonly usualCents: number | null
}

/**
 * A budget, prepared from a sentence (#1675): « mets mon budget courses à
 * 350 € ». The user saves it, through the route of the page.
 */
@Injectable()
export class BudgetDrafts {
  constructor(
    private readonly budgets: BudgetsService,
    private readonly envelopes: EnvelopeDrafts,
  ) {}

  readonly answers: Answers = {
    set_budget: (asked) => this.prepare(asked),
  }

  private async prepare(asked: Asked): Promise<Reply> {
    const said = Said.of(asked.question)
    const elsewhere = ELSEWHERE.find(([words]) => said.says(words))
    if (!asked.draft && elsewhere)
      return reply('text', elsewhere[1], { link: linkTo('/budget') })
    // « Un budget de 800 € pour Lisbonne »: spent once, not each month.
    const trip = asked.draft ? null : readEnvelopeName(said)
    if (!asked.details.categoryId && trip && isTrip(trip))
      return this.envelopes.create(asked)

    const draft = asked.draft ?? this.read(asked, said)
    const category = asked.known.categories.find(
      ({ id, kind }) => id === draft.categoryId && kind !== 'transfer',
    )
    const month = draft.from ?? monthOf(asked.today)
    if (!category) return this.whichCategory(draft, month, asked.now)
    const inEffect = await this.inEffect(
      {
        id: category.id,
        name: category.name,
        isIncome: category.kind === 'income',
      },
      month,
      asked.now,
    )
    return this.withCategory(asked, draft, inEffect)
  }

  private read({ question, details, today }: Asked, said: Said): Draft {
    const start = takeStart(said, today)
    return newDraft('budget', {
      categoryId: details.categoryId,
      amountCents: takeAmount(start?.rest ?? Said.of(question), true).cents,
      from: start?.month ?? null,
    })
  }

  private async whichCategory(
    draft: Draft,
    month: string,
    now: Date,
  ): Promise<Reply> {
    const { unbudgeted } = await this.budgets.month(month, undefined, now)
    return reply('text', 'Pour quelle catégorie ?', {
      draft: { ...draft, categoryId: null, asks: 'category' },
      followUps: unbudgeted.top
        .flatMap(({ categoryId, name }) => (categoryId && name ? [name] : []))
        .slice(0, OFFERED),
    })
  }

  private async inEffect(
    category: InEffect['category'],
    month: string,
    now: Date,
  ): Promise<InEffect> {
    const [budget, usual] = await Promise.all([
      this.budgets.month(month, undefined, now),
      this.budgets.suggest(month, USUAL_MONTHS),
    ])
    const own = (one: { readonly categoryId: string }) =>
      one.categoryId === category.id
    return {
      category,
      month,
      beforeCents:
        budget.items.find(own)?.targetCents ??
        budget.income.items.find(own)?.plannedCents ??
        null,
      usualCents: usual.items.find(own)?.suggestedCents || null,
    }
  }

  private withCategory(
    { question, draft: going }: Asked,
    draft: Draft,
    { category, month, beforeCents, usualCents }: InEffect,
  ): Reply {
    const thing = { kind: 'category', id: category.id } as const
    const said = going
      ? draft.amountCents
      : amountFrom(Said.of(question), draft.amountCents, beforeCents)
    const whole = said ?? (going && isAsUsual(question) ? usualCents : null)
    if (whole === null)
      return reply('text', `Combien par mois pour ${category.name} ?`, {
        thing,
        draft: {
          ...draft,
          categoryId: category.id,
          amountCents: null,
          asks: 'amount',
        },
        rows: [
          ...known('before', 'Aujourd’hui', beforeCents),
          ...known('usual', 'D’habitude', usualCents),
        ],
        followUps: usualCents === null ? [] : [AS_USUAL],
      })
    return reply('text', category.name, {
      thing,
      draft: {
        ...draft,
        categoryId: category.id,
        amountCents: whole,
        asks: null,
      },
      // For an app of before the card (#1675): the page where it is done.
      link: linkTo('/budget'),
      prepared: prepared({
        kind: 'budget',
        name: category.name,
        categoryId: category.id,
        amountCents: whole,
        beforeCents,
        from: month,
      }),
    })
  }
}

const AS_USUAL = 'Comme d’habitude'

const known = (id: string, name: string, amountCents: number | null) =>
  amountCents === null ? [] : [fact(id, name, { amountCents })]
