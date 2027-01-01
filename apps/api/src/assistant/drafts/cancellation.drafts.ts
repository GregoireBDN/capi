import { afterNextCharge, afterNextLabel } from '@capi/shared/recurring-page'
import { Injectable } from '@nestjs/common'
import { foldForMatch } from '#/common/fold-for-match'
import { type RecurringItemDto, RecurringService } from '#/recurring'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
} from '../answers/answer'
import { ComingBack, namedAmong } from '../answers/coming-back'
import { dayWords } from '../answers/period-words'
import { type Draft, newDraft } from './draft'
import { takeDue } from './due'
import { prepared } from './prepared'
import { Said } from './said'

const PAGE = '/subscriptions'
/** Names offered when none was said. */
const OFFERED = 4

const NOW = /\b(?:aujourd hui|maintenant|tout de suite|des ce jour)\b/
const AFTER_NEXT =
  /\b(?:apres (?:l echeance|(?:le|la) (?:prochaine?|derniere?))|(?:prochaine?|derniere?) (?:echeance|paiement|prelevement)|au renouvellement)\b/

/**
 * When it ends: a day to come, or after its next payment (`null`), as its
 * page does; `undefined` when nothing says it. « Hier » is the day it was
 * cancelled, not its last one.
 */
export function endSaid(said: Said, today: string): string | null | undefined {
  if (said.says(NOW)) return today
  if (said.says(AFTER_NEXT)) return null
  return takeDue(said, today)?.date ?? undefined
}

/**
 * A subscription that stops, prepared from a sentence (#1936): « j’ai
 * résilié Netflix ». Capi only stops counting on it, as its page does: the
 * user saves it, and tells the provider.
 */
@Injectable()
export class CancellationDrafts {
  constructor(
    private readonly recurring: RecurringService,
    private readonly comingBack: ComingBack,
  ) {}

  readonly answers: Answers = {
    cancel_subscription: (asked) => this.prepare(asked),
  }

  private async prepare(asked: Asked): Promise<Reply> {
    const { today } = asked
    const draft =
      asked.draft ??
      newDraft('cancellation', {
        dueDate: endSaid(Said.of(asked.question), today) ?? null,
      })
    const items = await this.comingBack.items(today, 'debit')
    const going = items.find(({ id }) => id === draft.itemId)
    if (going) return ending(draft, going, today)
    const { one, several } = namedAmong(asked, items)
    if (one) return ending(draft, one, today)
    return (await this.ended(asked)) ?? whichOne(draft, asked, several ?? items)
  }

  /** « J’ai résilié Netflix », once it is. */
  private async ended({
    question,
    details: { sought },
    today,
  }: Asked): Promise<Reply | undefined> {
    const said = ` ${foldForMatch(sought ?? question)} `
    const items = await this.recurring.list('confirmed', today)
    const item = items.find(
      ({ name, ended, direction }) =>
        ended &&
        direction === 'debit' &&
        said.includes(` ${foldForMatch(name)} `),
    )
    return item && stopped(item, today)
  }
}

const stopped = (item: RecurringItemDto, today: string) =>
  reply(
    'text',
    item.endedOn && item.endedOn > today
      ? `${item.name} s’arrête déjà le ${dayWords(item.endedOn, today)}.`
      : `${item.name} est déjà résilié.`,
    {
      thing: { kind: 'subscription', id: item.id },
      link: linkTo(PAGE),
    },
  )

function whichOne(
  draft: Draft,
  { details: { sought } }: Asked,
  items: readonly RecurringItemDto[],
): Reply {
  if (items.length === 0)
    return reply('text', 'Aucun abonnement à résilier.', {
      link: linkTo(PAGE),
    })
  return reply(
    'text',
    sought ? 'Je ne le trouve pas. Lequel ?' : 'Quel abonnement ?',
    {
      draft: { ...draft, itemId: null, asks: 'subscription' },
      followUps: [...items]
        .sort((a, b) => Number(b.isSubscription) - Number(a.isSubscription))
        .slice(0, OFFERED)
        .map(({ name }) => name),
    },
  )
}

function ending(draft: Draft, item: RecurringItemDto, today: string): Reply {
  // Its end is chosen already: it is changed on its page.
  if (item.endedOn) return stopped(item, today)
  const afterNext = afterNextCharge(item, today)
  const endedOn = draft.dueDate ?? afterNext ?? today
  const next = item.nextExpectedDate
  const isNextPaid = next !== null && next >= today && next < endedOn
  return reply('text', item.name, {
    thing: { kind: 'subscription', id: item.id },
    draft: { ...draft, itemId: item.id, asks: null },
    // For an app of before the card (#1675): the page where it is done.
    link: linkTo(PAGE),
    followUps: [
      ...(endedOn === today ? [] : ['Aujourd’hui']),
      ...(afterNext && afterNext !== endedOn ? [afterNextLabel(item)] : []),
    ],
    prepared: prepared({
      kind: 'cancellation',
      name: item.name,
      itemId: item.id,
      categoryId: item.categoryId,
      amountCents: Math.abs(item.typicalAmountCents) || null,
      cadence: item.cadence,
      dueDate: endedOn,
      date: isNextPaid ? next : null,
    }),
  })
}
