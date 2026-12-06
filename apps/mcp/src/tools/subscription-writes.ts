/**
 * `review_subscriptions` (#527): the month review's « Abonnements » step
 * through Claude. Detected series (`suggested`) are confirmed or dismissed,
 * optionally renamed or flagged as a fixed cost, through the routes already
 * open to write tokens (`PATCH /api/recurring/:id`). Cancelling (`endedOn`)
 * is not here: it is `cancel_subscription`, re-approved each time (#597).
 */
import { z } from 'zod'
import type { RecurringItemDto, RecurringSummaryDto } from '../api/types.js'
import { euros, thirdParty } from '../format.js'
import { normalize } from './lookup.js'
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
}

/** Counts in the confirmed totals once confirmed: live, not cancelled. */
const counts = (i: RecurringItemDto) => i.active && !i.ended

export const reviewSubscriptionsTool = defineTool({
  name: 'review_subscriptions',
  title: 'Confirmer ou écarter des abonnements détectés',
  description:
    'Confirm or dismiss the recurring items subscriptions flags as detected, optionally with a new name or the fixed-cost flag. A quarterly or yearly debit confirmed becomes prepaid (term 3 / 12). Cancelling is cancel_subscription.',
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
        }),
      )
      .min(1)
      .max(MAX_REVIEWED_ITEMS),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const [items, summary] = await Promise.all([
      api.get<RecurringItemDto[]>('/api/recurring'),
      api.get<RecurringSummaryDto>('/api/recurring/summary'),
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
      const body: Change['body'] = {}
      if (item.status !== target) body.status = target
      if (input.name !== undefined && input.name !== item.name)
        body.name = input.name
      if (
        input.fixed_cost !== undefined &&
        input.fixed_cost !== item.isFixedCost
      )
        body.isFixedCost = input.fixed_cost
      if (Object.keys(body).length === 0) {
        unchanged.push(
          `- ${thirdParty(item.name)} : déjà ${STATUS_LABEL[target]}`,
        )
      } else {
        changes.push({ item, action: input.action, body })
      }
    }
    if (changes.length === 0) {
      return ['Rien à modifier :', ...unchanged].join('\n')
    }

    const lines = changes.map(({ item, body }) => {
      const parts = [
        `${euros(item.typicalAmountCents)} · ${euros(item.monthlyEquivalentCents)} / mois · ${item.accountName}`,
      ]
      if (body.status) {
        parts.push(
          `${STATUS_LABEL[item.status]} → ${STATUS_LABEL[body.status as RecurringItemDto['status']]}`,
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
      return `- ${thirdParty(item.name)} : ${parts.join(' · ')}`
    })

    if (args.confirm !== true) {
      const added = (direction: RecurringItemDto['direction']) =>
        changes
          .filter(
            (c) =>
              c.body.status === 'confirmed' &&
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

    for (const { item, body } of changes) {
      await api.send<RecurringItemDto>(
        'PATCH',
        `/api/recurring/${item.id}`,
        body,
      )
    }
    return [
      `Fait (${changes.length}) :`,
      ...lines,
      'Pour revenir en arrière : « Abonnements » dans l’application.',
    ].join('\n')
  },
})
