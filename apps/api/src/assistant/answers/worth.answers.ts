import { Injectable } from '@nestjs/common'
import { DashboardService } from '#/dashboard'
import { EnvelopesService } from '#/envelopes'
import { ContactsService } from '#/owed'
import type { AssistantRowDto } from '../dto/reply.dto'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { curveOf, nextMonths, onCurve } from './over-months'
import { dayWords } from './period-words'

/** What the user has, what is set aside, and what people owe. */
@Injectable()
export class WorthAnswers {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly envelopes: EnvelopesService,
    private readonly contacts: ContactsService,
  ) {}

  readonly answers: Answers = {
    balances: (asked) => this.balances(asked),
    net_worth: (asked) => this.netWorth(asked),
    envelopes: (asked) => this.setAside(asked),
    owed: (asked) => this.owedNow(asked),
  }

  private async balances(asked: Asked): Promise<Reply> {
    const { details, today, now, drawn } = asked
    const { accounts, netWorth } = await this.dashboard.overview(undefined, {
      now,
    })
    const one = accounts.find(({ id }) => id === details.accountId)
    if (one)
      return onCurve(
        reply(one.balanceCents === null ? 'text' : 'figure', one.name, {
          thing: { kind: 'account', id: one.id },
          amountCents: one.balanceCents,
          caption: one.balanceDate
            ? `au ${dayWords(one.balanceDate, today)}`
            : 'Pas encore de solde',
          link: linkToThing(one.name, `/accounts/${one.id}`),
          followUps: one.balanceCents === null ? [] : nextMonths(asked),
        }),
        await curveOf(this.dashboard, asked, (id) => id === one.id),
        today,
      )
    if (accounts.length === 0)
      return reply('text', 'Pas encore de compte.', { link: linkTo('/import') })
    const cash = accounts.filter(({ group }) => group === 'cash')
    return onCurve(
      reply('figure', 'Comptes', {
        thing: { kind: 'page', id: '/accounts' },
        amountCents: netWorth.cashCents,
        caption: 'sur vos comptes',
        rows: drawn
          ? []
          : cash
              .slice(0, ROWS_SHOWN)
              .map((account) => row('account', account, account.balanceCents)),
        link: linkTo('/accounts'),
        followUps: nextMonths(asked),
      }),
      await curveOf(this.dashboard, asked, (id) =>
        cash.some((account) => account.id === id),
      ),
      today,
    )
  }

  private async netWorth(asked: Asked): Promise<Reply> {
    const { today, now, drawn } = asked
    const { accounts, netWorth } = await this.dashboard.overview(undefined, {
      now,
    })
    return onCurve(
      reply('figure', 'Patrimoine', {
        thing: { kind: 'page', id: '/accounts' },
        amountCents: netWorth.totalCents,
        caption: 'en tout, aujourd’hui',
        rows: drawn
          ? []
          : [...accounts]
              .sort((a, b) => (b.balanceCents ?? 0) - (a.balanceCents ?? 0))
              .slice(0, ROWS_SHOWN)
              .map((account) => row('account', account, account.balanceCents)),
        link: linkTo('/accounts'),
        followUps: nextMonths(asked),
      }),
      await curveOf(this.dashboard, asked, () => true),
      today,
    )
  }

  private async setAside({ details, now }: Asked): Promise<Reply> {
    const envelopes = await this.envelopes.list({}, { now })
    const one = envelopes.find(({ id }) => id === details.envelopeId)
    if (one)
      return reply('figure', one.name, {
        thing: { kind: 'envelope', id: one.id },
        amountCents: one.totalCents,
        caption: 'de côté',
        gauge:
          one.targetCents === null
            ? null
            : { usedCents: one.totalCents, totalCents: one.targetCents },
        link: linkToThing(one.name, `/envelopes/${one.id}`),
      })
    if (envelopes.length === 0)
      return reply('text', 'Pas encore d’enveloppe.', {
        link: linkTo('/reserves'),
      })
    return reply('figure', 'Enveloppes', {
      thing: { kind: 'page', id: '/reserves' },
      amountCents: envelopes.reduce(
        (sum, { totalCents }) => sum + totalCents,
        0,
      ),
      caption: 'de côté',
      rows: envelopes
        .slice(0, ROWS_SHOWN)
        .map((envelope) => row('envelope', envelope, envelope.totalCents)),
      link: linkTo('/reserves'),
    })
  }

  private async owedNow({ details }: Asked): Promise<Reply> {
    const contacts = await this.contacts.listContacts()
    const person = contacts.find(({ id }) => id === details.personId)
    if (person) return withPerson(person, netOf(person))

    const open = contacts
      .filter((one) => one.owedToMeCents > 0 || one.iOweCents > 0)
      .sort((a, b) => netOf(b) - netOf(a))
    const link = linkTo('/owed')
    if (open.length === 0)
      return reply('text', 'Personne ne doit rien.', { link })
    return reply('figure', 'Dépenses partagées', {
      thing: { kind: 'page', id: '/owed' },
      amountCents: open.reduce((sum, one) => sum + one.owedToMeCents, 0),
      caption: 'à recevoir',
      rows: open
        .slice(0, ROWS_SHOWN)
        .map((one) => row('person', one, netOf(one))),
      link,
    })
  }
}

interface Person {
  readonly id: string
  readonly name: string
  readonly owedToMeCents: number
  readonly iOweCents: number
}

const netOf = ({ owedToMeCents, iOweCents }: Person) =>
  owedToMeCents - iOweCents

function withPerson({ id, name }: Person, netCents: number): Reply {
  const rest: Partial<Reply> = {
    thing: { kind: 'person', id },
    link: linkToThing(name, `/owed/${id}`),
  }
  if (netCents === 0) return reply('text', `Tout est réglé avec ${name}.`, rest)
  return reply('figure', name, {
    ...rest,
    amountCents: Math.abs(netCents),
    caption: netCents > 0 ? 'vous doit' : 'à lui rendre',
  })
}

function row(
  kind: AssistantRowDto['kind'],
  { id, name }: { id: string; name: string },
  amountCents: number | null,
): AssistantRowDto {
  return { kind, id, name, amountCents, date: null }
}
