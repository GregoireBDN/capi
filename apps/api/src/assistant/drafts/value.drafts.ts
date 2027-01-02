import { Injectable } from '@nestjs/common'
import {
  AccountsService,
  type AccountWithBalance,
  isImportedAccount,
} from '#/accounts'
import {
  INVESTMENT_ACCOUNT_TYPES,
  POSITION_ACCOUNT_TYPES,
} from '#/database/schema'
import { InvestmentsService } from '#/investments'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { type Draft, newDraft } from './draft'
import { amountsSaid } from './money-said'
import { dayOf } from './new-entry'
import { prepared } from './prepared'
import { Said } from './said'

const PAGE = '/accounts'
const OFFERED = 4

/** What went in, out or up: never what the account is worth. */
const MOVED =
  /\b(?:verse\w*|vire\w*|place|depose\w*|ajout\w+|achete\w*|vendu\w*|invest\w+|gagne\w*|perdu\w*|(?:de|en) (?:plus|moins)|(?:monte|baisse|augmente|diminue|descendu|pris)\w* (?:de|d)|retire\w*)\b/
/** « Passé de 10 000 à 12 000 € »: the second one. */
const FROM_TO = /\bde .*\d.* a .*\d/

const isInvestment = ({ type }: Pick<AccountWithBalance, 'type'>) =>
  INVESTMENT_ACCOUNT_TYPES.some((one) => one === type)

/** A PEA or a compte-titres: made of its titles, no value is typed (#1955). */
const holdsTitles = ({ type }: Pick<AccountWithBalance, 'type'>) =>
  POSITION_ACCOUNT_TYPES.some((one) => one === type)

/** Its values are typed: neither computed from what it holds nor imported. */
const isTyped = (account: AccountWithBalance) =>
  account.type !== 'crypto' &&
  !holdsTitles(account) &&
  (isInvestment(account) || account.balanceOnly)

/**
 * What an account is worth, prepared from a sentence (#1936): « mon PEE vaut
 * 12 000 € ». The user saves it, as « Ajouter une valeur » does.
 */
@Injectable()
export class ValueDrafts {
  constructor(
    private readonly accounts: AccountsService,
    private readonly investments: InvestmentsService,
  ) {}

  readonly answers: Answers = { update_value: (asked) => this.prepare(asked) }

  private async prepare(asked: Asked): Promise<Reply> {
    const { details, today } = asked
    const accounts = await this.accounts.list()
    const draft = asked.draft ?? read(asked)
    const ofType = accounts.filter(({ type }) => type === details.accountType)
    const account =
      accounts.find(({ id }) => id === draft.accountId) ??
      (ofType.length === 1 ? ofType[0] : undefined)
    if (!asked.draft && Said.of(asked.question).says(MOVED))
      return toAccount('Ouvrez le placement à mettre à jour.', account)
    if (!account)
      return whichAccount(
        draft,
        (ofType.length > 0 ? ofType : accounts).filter(isTyped),
      )
    if (!isTyped(account)) return toAccount(whyNot(account), account)
    const going = { ...draft, accountId: account.id }
    const thing = { kind: 'account', id: account.id } as const
    if (going.amountCents === null)
      return reply('text', 'Combien vaut-il ?', {
        thing,
        draft: { ...going, asks: 'amount' },
      })
    if (!going.date || going.date > today)
      return reply('text', 'Quel jour ?', {
        thing,
        draft: { ...going, asks: 'day' },
        followUps: ['Aujourd’hui', 'Hier'],
      })
    return this.ready(going, account, { now: asked.now, date: going.date })
  }

  private async ready(
    draft: Draft,
    { id, name }: AccountWithBalance,
    { now, date }: { readonly now: Date; readonly date: string },
  ): Promise<Reply> {
    const kept = await this.investments.performance(id, now)
    const before = kept.snapshots.filter((one) => one.date <= date).at(-1)
    const sameDay = before?.date === date ? before : undefined
    // What its page fills in: a value saved without them would lose them.
    const isTypedInvested =
      !kept.investedBase && kept.contributionsSource !== 'links'
    const contributionsCents = sameDay
      ? sameDay.contributionsCents
      : isTypedInvested
        ? kept.contributionsCents
        : null
    return reply('text', name, {
      thing: { kind: 'account', id },
      draft: { ...draft, asks: null },
      link: linkToThing(name, `${PAGE}/${id}`),
      prepared: prepared({
        kind: 'value',
        name,
        accountId: id,
        accountName: name,
        amountCents: draft.amountCents,
        beforeCents: before?.valueCents ?? null,
        date,
        contributionsCents,
        note: sameDay?.note ?? null,
      }),
    })
  }
}

function read(asked: Asked): Draft {
  const { details, question, today } = asked
  const [first = null, second] = amountsSaid(question)
  const isMove = Said.of(question).says(FROM_TO)
  return newDraft('value', {
    accountId: details.accountId,
    // Two amounts, and nothing that says which: it is asked.
    amountCents: second === undefined ? first : isMove ? second : null,
    date: dayOf(asked, today),
  })
}

const whyNot = (account: AccountWithBalance): string => {
  if (account.type === 'crypto') return 'Sa valeur se calcule toute seule.'
  if (holdsTitles(account)) return 'Sa valeur vient de ses titres.'
  return isImportedAccount(account)
    ? 'Son solde vient de vos relevés.'
    : 'Ouvrez le compte pour corriger son solde.'
}

const toAccount = (says: string, account?: AccountWithBalance): Reply =>
  reply('text', says, {
    thing: account
      ? { kind: 'account', id: account.id }
      : { kind: 'page', id: PAGE },
    link: account
      ? linkToThing(account.name, `${PAGE}/${account.id}`)
      : linkTo(PAGE),
  })

function whichAccount(
  draft: Draft,
  accounts: readonly AccountWithBalance[],
): Reply {
  return accounts.length === 0
    ? reply('text', 'Pas encore de placement.', { link: linkTo(PAGE) })
    : reply('text', 'Quel placement ?', {
        draft: { ...draft, accountId: null, asks: 'account' },
        followUps: accounts.slice(0, OFFERED).map(({ name }) => name),
      })
}
