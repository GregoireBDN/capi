import { Injectable } from '@nestjs/common'
import { partsOfTotal } from '#/common/shares'
import { DatabaseService } from '#/database/database.service'
import { ownModuleIsOn } from '#/database/request-scope/module-switches'
import { CategorySharesService, ContactsService } from '#/owed'
import { type Asked, reply, type Reply } from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import type { AssistantPreparedShareDto } from '../dto/draft.dto'
import type { Draft } from './draft'
import { fractionOf } from './money-said'

/** Names offered when none was said. */
const OFFERED = 4

/** An expense, or one to be, and what it came to. */
interface Shared {
  readonly title: string
  readonly cents: number
  readonly thing?: Reply['thing']
}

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
   * Their part, the one usual with them when none is said; the question that
   * is missing otherwise.
   */
  async partOf(
    draft: Draft,
    { known }: Asked,
    { title, cents, thing = null }: Shared,
  ): Promise<AssistantPreparedShareDto | Reply> {
    const person = known.people.find(({ id }) => id === draft.personId)
    const name = person?.name ?? draft.personName
    if (!name)
      return reply('text', 'Avec qui ?', {
        thing,
        draft: { ...draft, personId: null, asks: 'person' },
        followUps: known.people.slice(0, OFFERED).map((one) => one.name),
      })
    const part = draft.partCents ?? (await this.fraction(draft, person, cents))
    if (part >= 1 && part <= cents)
      return { personId: person?.id ?? null, name, amountCents: part }
    return reply('text', `C’est plus que la dépense. Combien pour ${name} ?`, {
      thing,
      draft: { ...draft, partCents: null, partBps: null, asks: 'amount' },
      rows: [fact('whole', title, { amountCents: cents })],
      followUps: ['La moitié'],
    })
  }

  private async fraction(
    { partBps }: Draft,
    person: { readonly id: string } | undefined,
    cents: number,
  ): Promise<number> {
    const usual = person && (await this.contacts.getContact(person.id))
    const bps = partBps ?? usual?.usualShareBps ?? HALF_BPS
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
    const [shared] = await this.categoryShares.list(undefined, categoryId)
    const parts = (shared?.parts ?? []).filter(({ from }) => from <= day)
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

/** A question, and not a part. */
export const isReply = (one: AssistantPreparedShareDto | Reply): one is Reply =>
  'shape' in one
