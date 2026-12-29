import { Injectable } from '@nestjs/common'
import { AccountsService } from '#/accounts'
import { foldForMatch } from '#/common/fold-for-match'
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
  yesOrNo,
} from './answer'
import { ACCOUNT_TYPE_TITLES } from '../reading/account-words'
import { countWords } from './number-words'
import { curveOf, nextMonths, onCurve } from './over-months'
import { dayWords } from './period-words'
import {
  accountRow,
  type Chosen,
  isPast,
  worthChange,
  worthThen,
} from './worth-then'

/** What the user has, what is set aside, and what people owe. */
@Injectable()
export class WorthAnswers {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly envelopes: EnvelopesService,
    private readonly contacts: ContactsService,
    private readonly accounts: AccountsService,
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
    const checking = one
      ? [one]
      : accounts.filter(({ type }) => type === 'checking')
    if (details.measure === 'over' && checking.length > 0)
      return overdrawn(checking, today)
    if (one) return this.balance(asked, one)
    if (accounts.length === 0)
      return reply('text', 'Pas encore de compte.', { link: linkTo('/import') })
    if (details.measure === 'count') return howMany(accounts)
    if (details.measure === 'largest') return fullest(accounts)
    const type = details.accountType
    const shown = accounts.filter((account) =>
      type ? account.type === type : account.group === 'cash',
    )
    const chosen: Chosen = {
      name: type ? ACCOUNT_TYPE_TITLES[type] : 'Comptes',
      has: (id) => shown.some((account) => account.id === id),
      rest: { thing: PAGE, link: linkTo('/accounts') },
    }
    if (shown.length === 0)
      return reply('text', `Pas de compte « ${chosen.name} ».`, chosen.rest)
    const other = await this.otherDay(asked, chosen)
    if (other) return other
    return onCurve(
      reply('figure', chosen.name, {
        ...chosen.rest,
        amountCents: type ? sumOf(shown) : netWorth.cashCents,
        caption: 'en ce moment',
        rows: drawn ? [] : shown.slice(0, ROWS_SHOWN).map(accountRow),
        followUps: nextMonths(asked),
      }),
      await curveOf(this.dashboard, asked, chosen.has),
      today,
    )
  }

  private async balance(asked: Asked, one: Account): Promise<Reply> {
    const { id, name, balanceCents, balanceDate } = one
    const chosen: Chosen = {
      name,
      has: (accountId) => accountId === id,
      rest: {
        thing: { kind: 'account', id },
        link: linkToThing(name, `/accounts/${id}`),
      },
    }
    if (balanceCents === null)
      return reply('text', 'Pas encore de solde.', chosen.rest)
    const other = await this.otherDay(asked, chosen)
    if (other) return other
    return onCurve(
      reply('figure', name, {
        ...chosen.rest,
        amountCents: balanceCents,
        caption: balanceDate
          ? `au ${dayWords(balanceDate, asked.today)}`
          : 'en ce moment',
        followUps: nextMonths(asked),
      }),
      await curveOf(this.dashboard, asked, chosen.has),
      asked.today,
    )
  }

  /** Not what is there now: what was, or what changed since. */
  private otherDay(asked: Asked, chosen: Chosen): Promise<Reply> | null {
    const { details, drawn, today } = asked
    if (details.measure === 'compare')
      return worthChange(this.accounts, asked, chosen)
    return !drawn && isPast(details.period, today)
      ? worthThen(this.accounts, asked, { period: details.period, chosen })
      : null
  }

  private async netWorth(asked: Asked): Promise<Reply> {
    const { today, now, drawn } = asked
    const chosen: Chosen = {
      name: 'Patrimoine',
      has: () => true,
      rest: { thing: PAGE, link: linkTo('/accounts') },
    }
    const other = await this.otherDay(asked, chosen)
    if (other) return other
    const { accounts, netWorth } = await this.dashboard.overview(undefined, {
      now,
    })
    return onCurve(
      reply('figure', chosen.name, {
        ...chosen.rest,
        amountCents: netWorth.totalCents,
        caption: 'en tout, aujourd’hui',
        rows: drawn
          ? []
          : byBalance(accounts).slice(0, ROWS_SHOWN).map(accountRow),
        followUps: nextMonths(asked),
      }),
      await curveOf(this.dashboard, asked, chosen.has),
      today,
    )
  }

  private async setAside({ question, details, now }: Asked): Promise<Reply> {
    const envelopes = await this.envelopes.list({}, { now })
    const one = envelopes.find(({ id }) => id === details.envelopeId)
    if (one)
      return reply('figure', one.name, {
        thing: { kind: 'envelope', id: one.id },
        ...towards(one, foldForMatch(question)),
        words: enough(one, details.measure === 'within'),
        gauge:
          one.targetCents === null
            ? null
            : { usedCents: one.totalCents, totalCents: one.targetCents },
        link: linkToThing(one.name, `/envelopes/${one.id}`),
      })
    if (details.sought)
      return reply('text', `Pas d’enveloppe « ${details.sought} ».`, {
        rows: envelopes
          .slice(0, ROWS_SHOWN)
          .map((envelope) => row('envelope', envelope, envelope.totalCents)),
        link: linkTo('/reserves'),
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
    if (person)
      return withPerson(person, netOf(person), details.measure === 'done')

    const open = contacts
      .filter((one) => one.owedToMeCents > 0 || one.iOweCents > 0)
      .sort((a, b) => netOf(b) - netOf(a))
    const link = linkTo('/owed')
    if (details.sought)
      return reply('text', `Personne ne s’appelle « ${details.sought} ».`, {
        rows: open
          .slice(0, ROWS_SHOWN)
          .map((one) => row('person', one, netOf(one))),
        link,
      })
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

type Account = Awaited<
  ReturnType<DashboardService['overview']>
>['accounts'][number]

const PAGE = { kind: 'page', id: '/accounts' } as const

const sumOf = (accounts: readonly Account[]) =>
  accounts.reduce((sum, { balanceCents }) => sum + (balanceCents ?? 0), 0)
const byBalance = (accounts: readonly Account[]) =>
  [...accounts].sort((a, b) => (b.balanceCents ?? 0) - (a.balanceCents ?? 0))

function howMany(accounts: readonly Account[]): Reply {
  return reply('figure', 'Comptes', {
    thing: PAGE,
    words: countWords(accounts.length, 'compte'),
    rows: byBalance(accounts).slice(0, ROWS_SHOWN).map(accountRow),
    link: linkTo('/accounts'),
  })
}

/** « Quel compte a le plus d’argent ». */
function fullest(accounts: readonly Account[]): Reply {
  const [first, ...others] = byBalance(accounts)
  return reply('figure', first.name, {
    thing: { kind: 'account', id: first.id },
    amountCents: first.balanceCents,
    caption: 'le plus rempli',
    rows: others.slice(0, ROWS_SHOWN).map(accountRow),
    link: linkTo('/accounts'),
  })
}

/** « Je suis à découvert ? »: the lowest of the accounts one pays with. */
function overdrawn(accounts: readonly Account[], today: string): Reply {
  const [{ id, name, balanceCents, balanceDate }, ...others] = [
    ...byBalance(accounts),
  ].reverse()
  const red = (balanceCents ?? 0) < 0
  return reply('figure', name, {
    thing: { kind: 'account', id },
    words: yesOrNo(red),
    amountCents: Math.abs(balanceCents ?? 0),
    caption: [
      red ? 'à découvert' : 'sur le compte',
      balanceDate && `au ${dayWords(balanceDate, today)}`,
    ]
      .filter(Boolean)
      .join(' '),
    rows: others.slice(0, ROWS_SHOWN).map(accountRow),
    link: linkToThing(name, `/accounts/${id}`),
    followUps: ['Est-ce que je vais être à découvert ?'],
  })
}

/** « Il manque combien pour l’apport »: what is still to set aside. */
const MISSING = /\b(?:manque\w*|reste|loin|encore|assez)\b/

interface SetAside {
  readonly totalCents: number
  readonly targetCents: number | null
}

function towards(
  { totalCents, targetCents }: SetAside,
  said: string,
): Pick<Reply, 'amountCents' | 'caption'> {
  const missing = targetCents === null ? 0 : targetCents - totalCents
  return missing > 0 && MISSING.test(said)
    ? { amountCents: missing, caption: 'à mettre encore' }
    : { amountCents: totalCents, caption: 'de côté' }
}

/** « J’ai assez pour les vacances ? »: once its goal is there. */
function enough(
  { totalCents, targetCents }: SetAside,
  asked: boolean,
): string | null {
  if (!asked || targetCents === null) return null
  return totalCents >= targetCents ? 'Oui' : 'Pas encore'
}

interface Person {
  readonly id: string
  readonly name: string
  readonly owedToMeCents: number
  readonly iOweCents: number
}

const netOf = ({ owedToMeCents, iOweCents }: Person) =>
  owedToMeCents - iOweCents

function withPerson(
  { id, name }: Person,
  netCents: number,
  /** « Léa m’a remboursé ? » */
  whether: boolean,
): Reply {
  const rest: Partial<Reply> = {
    thing: { kind: 'person', id },
    link: linkToThing(name, `/owed/${id}`),
  }
  if (netCents === 0)
    return reply(
      'text',
      `${whether ? 'Oui, tout' : 'Tout'} est réglé avec ${name}.`,
      rest,
    )
  if (whether && netCents > 0)
    return reply('figure', name, {
      ...rest,
      words: 'Pas encore',
      amountCents: netCents,
      caption: 'à recevoir',
    })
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
