import { Injectable } from '@nestjs/common'
import { equalPart, partsOfTotal } from '#/common/shares'
import { DatabaseService } from '#/database/database.service'
import { ownModuleIsOn } from '#/database/request-scope/module-switches'
import { CategorySharesService, ContactsService } from '#/owed'
import { type Asked, reply, type Reply } from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import type { AssistantPreparedShareDto } from '../dto/draft.dto'
import { type Draft, WHOLE_BPS } from './draft'
import { fractionOf } from './money-said'
import { idsOf } from './people-said'

/** Names offered when none was said. */
const OFFERED = 4

/** An expense, or one to be, and what it came to. */
interface Shared {
  readonly title: string
  readonly cents: number
  readonly thing?: Reply['thing']
}

type Person = Pick<AssistantPreparedShareDto, 'personId' | 'name'>
type Part = Pick<Draft, 'partCents' | 'partBps' | 'isEach'>

/** As equal as cents go: the first ones take what is left over. */
function shared(cents: number, among: number): number[] {
  const each = Math.floor(cents / among)
  return Array.from(
    { length: among },
    (_, at) => each + (at < cents - each * among ? 1 : 0),
  )
}

/**
 * What each of several people takes (#1936): all the same as the user unless
 * said. « Un tiers » is each one's while something is left for the user;
 * « la moitié » is then of all of them together, as an amount is unless it is
 * « chacun ».
 */
function partsAmong(
  cents: number,
  among: number,
  { partCents, partBps, isEach }: Part,
): number[] {
  const all = (each: number) => Array.from({ length: among }, () => each)
  if (partCents !== null)
    return isEach ? all(partCents) : shared(partCents, among)
  if (partBps === null) return all(Math.max(1, equalPart(cents, among + 1)))
  const part = Math.max(1, fractionOf(cents, partBps))
  return isEach || partBps * (among + 1) <= WHOLE_BPS
    ? all(part)
    : shared(part, among)
}

/** « Léa », « Léa et Hugo », « Léa, Hugo et Zoé ». */
const namesOf = (people: readonly Person[]) =>
  people
    .map(({ name }) => name)
    .join(', ')
    .replace(/, ([^,]*)$/, ' et $1')

/** Who an expense is shared with, and their part of it (#1929). */
@Injectable()
export class WithPerson {
  constructor(
    private readonly database: DatabaseService,
    private readonly contacts: ContactsService,
    private readonly categoryShares: CategorySharesService,
  ) {}

  isOn(): Promise<boolean> {
    return ownModuleIsOn(this.database.db, 'shared-expenses')
  }

  /**
   * The part of each, the one usual with someone alone when none is said;
   * the question that is missing otherwise.
   */
  async partsOf(
    draft: Draft,
    { known }: Asked,
    { title, cents, thing = null }: Shared,
  ): Promise<AssistantPreparedShareDto[] | Reply> {
    const people: Person[] = [
      ...idsOf(draft).flatMap((personId) => {
        const one = known.people.find(({ id }) => id === personId)
        return one ? [{ personId, name: one.name }] : []
      }),
      ...(draft.personName ? [{ personId: null, name: draft.personName }] : []),
    ]
    if (people.length === 0)
      return reply('text', 'Avec qui ?', {
        thing,
        draft: { ...draft, personId: null, otherIds: [], asks: 'person' },
        followUps: known.people.slice(0, OFFERED).map((one) => one.name),
      })
    const parts =
      people.length === 1
        ? [draft.partCents ?? (await this.fraction(draft, people[0], cents))]
        : partsAmong(cents, people.length, draft)
    const isIn =
      parts.every((part) => part >= 1) &&
      parts.reduce((sum, part) => sum + part, 0) <= cents
    if (isIn)
      return people.map((one, at) => ({ ...one, amountCents: parts[at] }))
    const names = namesOf(people)
    return reply('text', `C’est plus que la dépense. Combien pour ${names} ?`, {
      thing,
      draft: {
        ...draft,
        partCents: null,
        partBps: null,
        isEach: false,
        asks: 'amount',
      },
      rows: [fact('whole', title, { amountCents: cents })],
      followUps: ['La moitié'],
    })
  }

  private async fraction(
    { partBps }: Draft,
    { personId }: Person,
    cents: number,
  ): Promise<number> {
    const usual = personId && (await this.contacts.getContact(personId))
    const bps = partBps ?? (usual ? usual.usualShareBps : null) ?? HALF_BPS
    // A cent shared in two is someone's all the same.
    return Math.max(1, fractionOf(cents, bps))
  }

  /** What its category does by itself (#1879), while that is shown. */
  async usual(
    categoryId: string,
    cents: number,
    day: string,
  ): Promise<AssistantPreparedShareDto[]> {
    if (!(await this.isOn())) return []
    const [usual] = await this.categoryShares.list(undefined, categoryId)
    const parts = (usual?.parts ?? []).filter(({ from }) => from <= day)
    return partsOfTotal(
      cents,
      parts.map(({ bps }) => bps),
    ).flatMap((amountCents, at) =>
      amountCents > 0
        ? [
            {
              personId: parts[at].contactId,
              name: parts[at].contactName,
              amountCents,
            },
          ]
        : [],
    )
  }
}

const HALF_BPS = 5_000

/** A question, and no parts. */
export const isReply = (
  one: AssistantPreparedShareDto[] | Reply,
): one is Reply => 'shape' in one
