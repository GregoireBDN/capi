/**
 * `review_subscriptions` (#527): the month review's « Abonnements » step
 * through Claude. Detected series (`suggested`) are confirmed or dismissed,
 * optionally renamed or flagged as a fixed cost (`PATCH /api/recurring/:id`).
 * A confirmed debit, or credit (#950, the housing benefit for two), can
 * also be shared with a contact (`PUT /api/recurring/:id/share`) and change plan
 * (`POST /api/recurring/:id/plan`, « Changer d'offre ») (#930). Cancelling
 * (`endedOn`) is not here: it is `cancel_subscription`, re-approved each time
 * (#597); stopping a share, reactivating and adding one by hand stay in the app.
 */
import { z } from 'zod'
import type {
  ChangePlanDto,
  ContactDto,
  RecurringItemDto,
  RecurringSummaryDto,
  SetRecurringShareDto,
} from '../api/types.js'
import { euros, frenchDate, parseEuros, thirdParty } from '../format.js'
import { normalize } from './lookup.js'
import { pickContact } from './owed.js'
import { defineTool, ToolInputError } from './tool.js'
import { confirmSchema, PREVIEW_FOOTER, PREVIEW_HEADER } from './write.js'

/** Most items one call may review. */
export const MAX_REVIEWED_ITEMS = 30

type Action = 'confirm' | 'dismiss'

const TARGET: Record<Action, 'confirmed' | 'dismissed'> = {
  confirm: 'confirmed',
  dismiss: 'dismissed',
}

const STATUS_LABEL: Record<RecurringItemDto['status'], string> = {
  suggested: 'détecté',
  confirmed: 'confirmé',
  dismissed: 'écarté',
}

/** Term of the prepaid item a confirmed quarterly or yearly debit becomes (#439). */
function prepaidTerm(item: RecurringItemDto): number | null {
  if (item.direction !== 'debit' || item.termMonths !== null) return null
  return item.cadence === 'quarterly'
    ? 3
    : item.cadence === 'yearly'
      ? 12
      : null
}

/** The item named `input` (its id, or its name) among the live ones. */
function pickItem(items: RecurringItemDto[], input: string): RecurringItemDto {
  const live = items.filter((i) => !i.ended)
  const byId = live.find((i) => i.id.toLowerCase() === input.toLowerCase())
  if (byId) return byId
  const key = normalize(input)
  const exact = live.filter((i) => normalize(i.name) === key)
  const matches =
    exact.length > 0
      ? exact
      : live.filter((i) => normalize(i.name).includes(key))
  // A name shared by a detection and a confirmed item: the detection.
  const suggested = matches.filter((i) => i.status === 'suggested')
  const picked = suggested.length === 1 ? suggested : matches
  if (picked.length === 1 && picked[0]) return picked[0]
  if (picked.length > 1) {
    throw new ToolInputError(
      `Plusieurs éléments correspondent à « ${input} » : ${picked.map((i) => `${thirdParty(i.name)} (${i.accountName}, ${STATUS_LABEL[i.status]}, id ${i.id})`).join(', ')}. Rien n'a été modifié ; précisez avec l'id.`,
    )
  }
  throw new ToolInputError(
    `Aucun élément récurrent ne s'appelle « ${input} » ; voyez la liste avec subscriptions. Rien n'a été modifié.`,
  )
}

interface Change {
  item: RecurringItemDto
  action: Action
  body: { status?: string; name?: string; isFixedCost?: boolean }
  share?: { body: SetRecurringShareDto; line: string }
  plan?: { body: ChangePlanDto; line: string }
}

interface ShareInput {
  contact: string
  percent?: string
  amount?: string
  from?: string
}

interface PlanInput {
  amount: string
  cadence: 'monthly' | 'weekly'
  starts_on: string
  credit?: string
}

/** Positive cents from euros (or a rate, 50 → 5000 basis points) as text. */
function positive(text: string, what: string, max?: number): number {
  const parsed = parseEuros(text.replace(/%/g, ''))
  if (!parsed || parsed.sign === '-' || parsed.cents === 0) {
    throw new ToolInputError(
      `${what} « ${text} » n'est pas valable. Rien n'a été modifié.`,
    )
  }
  if (max !== undefined && parsed.cents > max) {
    throw new ToolInputError(
      `${what} dépasse ${max / 100}. Rien n'a été modifié.`,
    )
  }
  return parsed.cents
}

/** The share to set on `item`, or null when it already is. */
function shareChange(
  item: RecurringItemDto,
  input: ShareInput,
  contacts: ContactDto[],
): Change['share'] | null {
  if ((input.percent === undefined) === (input.amount === undefined)) {
    throw new ToolInputError(
      `Partage de ${thirdParty(item.name)} : donnez percent ou amount, pas les deux. Rien n'a été modifié.`,
    )
  }
  const bps =
    input.percent !== undefined
      ? positive(input.percent, 'Le pourcentage', 10_000)
      : undefined
  const amountCents =
    input.amount !== undefined
      ? positive(input.amount, 'Le montant')
      : undefined
  if (input.from !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.from)) {
    throw new ToolInputError(
      `from « ${input.from} » : un mois AAAA-MM. Rien n'a été modifié.`,
    )
  }
  const known = pickContact(contacts, input.contact)
  const current = item.share
  if (
    current &&
    input.from === undefined &&
    (known
      ? current.contactId === known.id
      : normalize(current.contactName) === normalize(input.contact)) &&
    current.bps === (bps ?? null) &&
    current.amountCents === (amountCents ?? null)
  ) {
    return null
  }
  const who = known
    ? thirdParty(known.name)
    : `« ${input.contact.trim()} » (nouveau contact)`
  // A recurring income shared (#950): their part of each credit is owed
  // to them.
  const each = item.direction === 'credit' ? 'versement' : 'prélèvement'
  const part =
    bps !== undefined
      ? `${bps / 100} % de chaque ${each} (${euros(Math.round((item.typicalAmountCents * bps) / 10_000))})`
      : `${euros(amountCents ?? 0)} par ${each}`
  const since = input.from
    ? ` dès ${input.from.slice(5)}/${input.from.slice(0, 4)}`
    : ' dès ce mois-ci'
  const replaced = current
    ? ` (remplace ${thirdParty(current.contactName)} ${current.bps !== null ? `${current.bps / 100} %` : euros(current.amountCents ?? 0)})`
    : ''
  return {
    body: {
      ...(known
        ? { contactId: known.id }
        : { contactName: input.contact.trim() }),
      ...(bps !== undefined ? { bps } : { amountCents }),
      ...(input.from ? { from: `${input.from}-01` } : {}),
    },
    line: `partagé avec ${who} : ${part}${since}${replaced}`,
  }
}

/** « Changer d'offre », or null when the item already has that plan. */
function planChange(
  item: RecurringItemDto,
  input: PlanInput,
): Change['plan'] | null {
  if (item.termMonths !== null) {
    throw new ToolInputError(
      `${thirdParty(item.name)} est prépayé : son offre se change dans l'application (« Abonnements »). Rien n'a été modifié.`,
    )
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.starts_on)) {
    throw new ToolInputError(
      `starts_on « ${input.starts_on} » : une date AAAA-MM-JJ. Rien n'a été modifié.`,
    )
  }
  const amountCents = positive(input.amount, 'Le prix')
  const creditCents =
    input.credit !== undefined ? positive(input.credit, 'Le crédit') : null
  if (
    item.typicalAmountCents === amountCents &&
    item.cadence === input.cadence &&
    item.startsOn === input.starts_on &&
    item.creditCents === creditCents
  ) {
    return null
  }
  const credit = creditCents !== null ? `, crédit ${euros(creditCents)}` : ''
  return {
    body: {
      amountCents,
      cadence: input.cadence,
      startsOn: input.starts_on,
      creditCents,
    },
    line: `nouvelle offre : ${euros(amountCents)} ${input.cadence === 'monthly' ? 'par mois' : 'par semaine'} dès le ${frenchDate(input.starts_on)}${credit}`,
  }
}

/** Counts in the confirmed totals once confirmed: live, not cancelled. */
const counts = (i: RecurringItemDto) => i.active && !i.ended

export const reviewSubscriptionsTool = defineTool({
  name: 'review_subscriptions',
  title: 'Confirmer ou écarter des abonnements détectés',
  description:
    'Confirm or dismiss detected recurring items (name, fixed cost); a quarterly or yearly debit confirmed becomes prepaid. Confirmed items can be shared (% or euros); debits change plan. Cancelling: cancel_subscription.',

  write: { idempotent: true },
  inputSchema: {
    items: z
      .array(
        z.object({
          subscription: z
            .string()
            .min(1)
            .max(100)
            .describe('Name as subscriptions shows it, or id.'),
          action: z.enum(['confirm', 'dismiss']),
          name: z.string().trim().min(1).max(100).optional(),
          fixed_cost: z.boolean().optional(),
          share: z
            .object({
              contact: z.string().trim().min(1).max(100),
              percent: z.string().optional(),
              amount: z.string().optional(),
              from: z.string().optional().describe('YYYY-MM'),
            })
            .optional(),
          plan: z
            .object({
              amount: z.string(),
              cadence: z.enum(['monthly', 'weekly']),
              starts_on: z.string().describe('YYYY-MM-DD'),
              credit: z.string().optional(),
            })
            .optional(),
        }),
      )
      .min(1)
      .max(MAX_REVIEWED_ITEMS),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const sharing = args.items.some((i) => i.share !== undefined)
    const [items, summary, contacts] = await Promise.all([
      api.get<RecurringItemDto[]>('/api/recurring'),
      api.get<RecurringSummaryDto>('/api/recurring/summary'),
      sharing
        ? api.get<ContactDto[]>('/api/contacts', { archived: 'true' })
        : Promise.resolve([]),
    ])
    const changes: Change[] = []
    const unchanged: string[] = []
    const seen = new Set<string>()
    for (const input of args.items) {
      const item = pickItem(items, input.subscription)
      if (seen.has(item.id)) {
        throw new ToolInputError(
          `${thirdParty(item.name)} est cité deux fois. Rien n'a été modifié.`,
        )
      }
      seen.add(item.id)
      const target = TARGET[input.action]
      if (item.status !== 'suggested' && item.status !== target) {
        throw new ToolInputError(
          `${thirdParty(item.name)} est déjà ${STATUS_LABEL[item.status]} : cela se change dans l'application (« Abonnements »). Rien n'a été modifié.`,
        )
      }
      if (
        (input.share || input.plan) &&
        (input.action !== 'confirm' ||
          (input.plan !== undefined && item.direction !== 'debit'))
      ) {
        throw new ToolInputError(
          `${thirdParty(item.name)} : seul un élément confirmé se partage, seul un prélèvement change d'offre. Rien n'a été modifié.`,
        )
      }
      const plan = input.plan ? planChange(item, input.plan) : null
      const share = input.share
        ? shareChange(item, input.share, contacts)
        : null
      const body: Change['body'] = {}
      // A new plan confirms the item itself (and keeps it from turning prepaid).
      if (item.status !== target && !plan) body.status = target
      if (input.name !== undefined && input.name !== item.name)
        body.name = input.name
      if (
        input.fixed_cost !== undefined &&
        input.fixed_cost !== item.isFixedCost
      )
        body.isFixedCost = input.fixed_cost
      if (Object.keys(body).length === 0 && !plan && !share) {
        unchanged.push(
          `- ${thirdParty(item.name)} : déjà ${STATUS_LABEL[target]}`,
        )
      } else {
        changes.push({
          item,
          action: input.action,
          body,
          ...(plan ? { plan } : {}),
          ...(share ? { share } : {}),
        })
      }
    }
    if (changes.length === 0) {
      return ['Rien à modifier :', ...unchanged].join('\n')
    }

    const lines = changes.map(({ item, body, plan, share }) => {
      const parts = [
        `${euros(item.typicalAmountCents)} · ${euros(item.monthlyEquivalentCents)} / mois · ${item.accountName}`,
      ]
      const status = body.status ?? (plan ? 'confirmed' : undefined)
      if (status && status !== item.status) {
        parts.push(
          `${STATUS_LABEL[item.status]} → ${STATUS_LABEL[status as RecurringItemDto['status']]}`,
        )
      }
      if (body.name) parts.push(`nom « ${body.name} »`)
      if (body.isFixedCost !== undefined)
        parts.push(body.isFixedCost ? 'charge fixe' : 'plus une charge fixe')
      const term = body.status === 'confirmed' ? prepaidTerm(item) : null
      if (term !== null) {
        parts.push(
          `devient un prépayé de ${term} mois (hors moyennes, renouvellement rappelé)`,
        )
      }
      if (plan) parts.push(plan.line)
      if (share) parts.push(share.line)
      return `- ${thirdParty(item.name)} : ${parts.join(' · ')}`
    })

    if (args.confirm !== true) {
      const added = (direction: RecurringItemDto['direction']) =>
        changes
          .filter(
            (c) =>
              c.body.status === 'confirmed' &&
              !c.plan &&
              c.item.direction === direction &&
              counts(c.item),
          )
          .reduce((sum, c) => sum + c.item.yearlyCostCents, 0)
      const total = (yearly: number, extra: number) =>
        `${euros(Math.round(yearly / 12))} → ${euros(Math.round((yearly + extra) / 12))} / mois`
      const effect: string[] = []
      const debits = added('debit')
      const credits = added('credit')
      if (debits > 0)
        effect.push(
          `Prélèvements récurrents confirmés : ${total(summary.debits.yearlyCents, debits)}.`,
        )
      if (credits > 0)
        effect.push(
          `Revenus récurrents confirmés : ${total(summary.credits.yearlyCents, credits)}.`,
        )
      return [
        PREVIEW_HEADER,
        ...lines,
        ...(unchanged.length > 0 ? ['Déjà fait :', ...unchanged] : []),
        ...effect,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    for (const { item, body, plan, share } of changes) {
      if (plan) {
        await api.send('POST', `/api/recurring/${item.id}/plan`, plan.body)
      }
      if (Object.keys(body).length > 0) {
        await api.send<RecurringItemDto>(
          'PATCH',
          `/api/recurring/${item.id}`,
          body,
        )
      }
      if (share) {
        await api.send('PUT', `/api/recurring/${item.id}/share`, share.body)
      }
    }
    return [
      `Fait (${changes.length}) :`,
      ...lines,
      'Pour revenir en arrière : « Abonnements » dans l’application.',
    ].join('\n')
  },
})
