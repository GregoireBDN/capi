import { monthsUntil } from '@capi/shared/envelopes'
import { Injectable } from '@nestjs/common'
import { foldForMatch } from '#/common/fold-for-match'
import { BANK_ACCOUNT_TYPES } from '#/database/schema'
import { EnvelopesService } from '#/envelopes'
import {
  type Answers,
  type Asked,
  linkTo,
  linkToThing,
  reply,
  type Reply,
} from '../answers/answer'
import { fact } from '../answers/at-a-glance'
import type { KnownNames } from '../reading/details'
import { type Draft, DRAFT_AMOUNT_MAX_CENTS, newDraft } from './draft'
import { takeDue } from './due'
import { lookOf, readEnvelopeName } from './envelope-name'
import { prepared } from './prepared'
import { Said, takeAmount } from './said'

/** Names offered when none was said. */
const OFFERED = 4
const KINDS_OF_ENVELOPE = ['Voyage', 'Achat', 'Cadeaux', 'Imprévus']
const NO_IDEA = 'Je ne sais pas'

/** Taking out, or from one to another: on the envelope's page only. */
const MOVES =
  /\b(?:retir\w+|sors|sortir|enlev\w+|supprim\w+|efface\w*|repren\w+|recuper\w+|vide\w*)\b|\b(?:pass\w+|transfer\w+|depla\w+)\b.*\bde\b.*\b(?:a|vers|dans)\b/

/** An account money can be put aside from. */
interface Source {
  readonly id: string
  readonly name: string
  readonly freeCents: number
}

const isBank = ({ type }: KnownNames['accounts'][number]) =>
  (BANK_ACCOUNT_TYPES as readonly string[]).includes(type)

/** « Cet été » is over or near in June to August: « Dans 6 mois » instead. */
function daysOffered(today: string): string[] {
  const month = Number(today.slice(5, 7))
  const isSummer = month >= 6 && month <= 8
  return [isSummer ? 'Dans 6 mois' : 'Cet été', 'Dans un an', 'Pas de date']
}

/** What a new envelope aims at: « 200 € par mois » makes a total by its day. */
function targetOf(draft: Draft, today: string): number | null {
  if (draft.amountCents === null || !draft.isMonthly) return draft.amountCents
  if (draft.dueDate === null) return null
  const cents = draft.amountCents * monthsUntil(today, draft.dueDate)
  return cents <= DRAFT_AMOUNT_MAX_CENTS ? cents : null
}

/**
 * An envelope and the money put in one, prepared from a sentence (#1675):
 * « crée une enveloppe Lisbonne de 800 € pour juin ». One question at a time
 * for what is missing; the user saves it, through the routes of Réserves.
 */
@Injectable()
export class EnvelopeDrafts {
  constructor(private readonly envelopes: EnvelopesService) {}

  readonly answers: Answers = {
    create_envelope: (asked) => this.create(asked),
    add_to_envelope: (asked) => this.topUp(asked),
  }

  /** Also « un budget de 800 € pour Lisbonne », spent once. */
  create(asked: Asked): Promise<Reply> {
    const draft = asked.draft ?? this.read(asked)
    return Promise.resolve(this.nextOf(draft, asked))
  }

  private read({ question, today }: Asked): Draft {
    const due = takeDue(Said.of(question), today)
    const amount = takeAmount(due?.rest ?? Said.of(question), false)
    return newDraft('envelope', {
      name: readEnvelopeName(amount.rest),
      amountCents: amount.cents,
      isMonthly: amount.cents !== null && amount.isMonthly,
      dueDate: due?.date ?? null,
      noDueDate: due?.date === null,
    })
  }

  /** The first thing missing, or the envelope as it would be created. */
  private nextOf(draft: Draft, { known, today }: Asked): Reply {
    const { name } = draft
    if (!name)
      return reply('text', 'Une enveloppe pour quoi ?', {
        draft: { ...draft, asks: 'name' },
        followUps: KINDS_OF_ENVELOPE,
      })
    const same = known.envelopes.find(
      (one) => foldForMatch(one.name) === foldForMatch(name),
    )
    if (same)
      return reply('text', `L’enveloppe ${same.name} existe déjà.`, {
        link: linkToThing(same.name, `/envelopes/${same.id}`),
      })
    if (draft.amountCents === null && !draft.noAmount)
      return this.howMuch(draft)
    const isOpen = draft.dueDate === null && !draft.noDueDate
    if (isOpen && draft.amountCents !== null)
      return reply('text', 'Pour quand ?', {
        draft: { ...draft, asks: 'due' },
        followUps: daysOffered(today),
      })
    const targetCents = targetOf(draft, today)
    // So much a month, and no day to stop at: the total has to be said.
    if (draft.amountCents !== null && targetCents === null)
      return this.howMuch({ ...draft, amountCents: null, isMonthly: false })
    return reply('text', name, {
      draft: {
        ...draft,
        amountCents: targetCents,
        isMonthly: false,
        asks: null,
      },
      // For an app of before the card (#1675): the page where it is done.
      link: linkTo('/reserves'),
      prepared: prepared({
        kind: 'envelope',
        name,
        ...lookOf(name, known),
        amountCents: targetCents,
        monthlyCents:
          targetCents !== null && draft.dueDate !== null
            ? Math.ceil(targetCents / monthsUntil(today, draft.dueDate))
            : null,
        dueDate: draft.dueDate,
      }),
    })
  }

  private howMuch(draft: Draft): Reply {
    return reply('text', 'Combien au total ?', {
      draft: { ...draft, asks: 'amount' },
      followUps: [NO_IDEA],
    })
  }

  private async topUp(asked: Asked): Promise<Reply> {
    const { details, known, question } = asked
    const said = Said.of(question)
    const draft = asked.draft ?? this.readTopUp(asked, said)
    const envelope = known.envelopes.find(({ id }) => id === draft.envelopeId)
    if (!asked.draft && said.says(MOVES))
      return reply('text', 'Ça se fait dans l’enveloppe.', {
        link: envelope
          ? linkToThing(envelope.name, `/envelopes/${envelope.id}`)
          : linkTo('/reserves'),
      })
    if (!envelope) {
      // « Mets 50 € de côté pour un vélo »: nothing holds it yet.
      const isNew = !details.envelopeId && said.says(/\bpour\b/)
      if (known.envelopes.length === 0 || (!asked.draft && isNew))
        return this.create({ ...asked, draft: null })
      return reply('text', 'Dans quelle enveloppe ?', {
        draft: { ...draft, envelopeId: null, asks: 'envelope' },
        followUps: known.envelopes.slice(0, OFFERED).map(({ name }) => name),
      })
    }
    const source = await this.sourceOf(draft, known)
    if (!source)
      return reply('text', 'Aucun compte n’a d’argent disponible.', {
        link: linkTo('/reserves'),
      })
    return this.intoOne(draft, { envelope, source })
  }

  private readTopUp({ details, known }: Asked, said: Said): Draft {
    const account = known.accounts.find(({ id }) => id === details.accountId)
    return newDraft('top_up', {
      envelopeId: details.envelopeId,
      accountId: account && isBank(account) ? account.id : null,
      amountCents: takeAmount(said, false).cents,
    })
  }

  /** The account that was named, else the one with the most to take. */
  private async sourceOf(
    { accountId }: Draft,
    { accounts }: KnownNames,
  ): Promise<Source | null> {
    const sources: Source[] = []
    for (const { id, name } of accounts.filter(
      (one) => isBank(one) && (accountId === null || one.id === accountId),
    )) {
      const { freeCents } = await this.envelopes.forAccount(id)
      if ((freeCents ?? 0) > 0)
        sources.push({ id, name, freeCents: freeCents! })
    }
    return sources.sort((a, b) => b.freeCents - a.freeCents).at(0) ?? null
  }

  private intoOne(
    draft: Draft,
    into: { envelope: { id: string; name: string }; source: Source },
  ): Reply {
    const { envelope, source } = into
    const thing = { kind: 'envelope', id: envelope.id } as const
    const { amountCents } = draft
    if (amountCents === null || amountCents > source.freeCents)
      return reply(
        'text',
        amountCents === null
          ? `Combien pour ${envelope.name} ?`
          : 'Il n’y a pas assez. Combien ?',
        {
          thing,
          draft: {
            ...draft,
            envelopeId: envelope.id,
            amountCents: null,
            asks: 'amount',
          },
          rows: [
            fact('free', 'Disponible', {
              amountCents: source.freeCents,
              detail: source.name,
            }),
          ],
        },
      )
    return reply('text', envelope.name, {
      thing,
      draft: { ...draft, envelopeId: envelope.id, asks: null },
      // For an app of before the card (#1675): the page where it is done.
      link: linkTo('/reserves'),
      prepared: prepared({
        kind: 'top_up',
        name: envelope.name,
        envelopeId: envelope.id,
        accountId: source.id,
        accountName: source.name,
        amountCents,
      }),
    })
  }
}
