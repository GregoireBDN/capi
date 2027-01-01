import { z } from 'zod'
import type {
  RecurringItemDto,
  RecurringSummaryDto,
  UnfollowedExpenseDto,
  YearAheadDto,
} from '../api/types.js'
import {
  addDays,
  euros,
  frenchDate,
  parisToday,
  signedEuros,
  THIRD_PARTY_NOTE,
  thirdParty,
} from '../format.js'
import { CADENCE_LABELS } from './labels.js'
import { defineTool } from './tool.js'
import { yearAheadLines } from './year-ahead.js'

function itemKind(item: RecurringItemDto): string {
  const cadence =
    item.termMonths === null
      ? CADENCE_LABELS[item.cadence]
      : `prépayé pour ${item.termMonths} mois`
  const kinds = [
    item.isSubscription ? 'abonnement' : null,
    item.isFixedCost ? 'charge fixe' : null,
    item.amountType === 'variable' ? 'montant variable' : null,
    // #767: the owner's amount, the detected one beside it.
    item.amountOverrideCents !== null
      ? `montant fixé à la main (détecté : ${euros(item.detectedAmountCents)})`
      : null,
    // #661: its charge is created ahead, on its day (« Prévu »).
    item.createsExpected &&
    item.status === 'confirmed' &&
    item.direction === 'debit' &&
    item.termMonths === null &&
    (item.cadence === 'monthly' || item.cadence === 'weekly')
      ? 'opération créée à l’avance'
      : null,
  ].filter(Boolean)
  return [cadence, ...kinds].join(', ')
}

/**
 * Who pays a part of it, on its own (#359) or by its category (#1879), and
 * the owner's part; null when nobody does.
 */
function sharedWith(item: RecurringItemDto): string | null {
  const { share, categoryParts, direction } = item
  const each = direction === 'credit' ? 'versement' : 'prélèvement'
  const people = share
    ? [
        `${thirdParty(share.contactName)} (${share.bps !== null ? `${share.bps / 100} %` : `${euros(share.amountCents ?? 0)} par ${each}`})`,
      ]
    : categoryParts.map(
        ({ contactName, bps }) => `${thirdParty(contactName)} (${bps / 100} %)`,
      )
  if (people.length === 0) return null
  const by = share ? '' : ' par sa catégorie'
  return `partagé${by} avec ${people.join(', ')}, ma part ${euros(item.ownMonthlyEquivalentCents)} / mois`
}

function itemLine(item: RecurringItemDto): string {
  const parts = [
    `${euros(item.typicalAmountCents)} (${itemKind(item)})`,
    `${euros(item.monthlyEquivalentCents)} / mois, ${euros(item.yearlyCostCents)} / an`,
    item.renewalDate
      ? `renouvellement le ${frenchDate(item.renewalDate)}`
      : item.nextExpectedDate
        ? `prochain ${frenchDate(item.nextExpectedDate)}`
        : null,
    item.categoryName,
    item.accountName,
    sharedWith(item),
  ].filter(Boolean)
  const priceChange =
    item.priceChangeCents !== null && item.priceChangeCents !== 0
      ? ` [prix ${signedEuros(item.priceChangeCents)} le ${frenchDate(item.priceChangedOn)}]`
      : ''
  const suggested =
    item.status === 'suggested'
      ? ' [détecté, non confirmé : review_subscriptions]'
      : ''
  const ending =
    item.endedOn && !item.ended
      ? ` [résilié, plus de prélèvement à partir du ${frenchDate(item.endedOn)}]`
      : ''
  const reminder = item.renewalReminder
    ? ' [renouvellement à décider : garder ou résilier dans l’application]'
    : ''
  return `- ${thirdParty(item.name)} : ${parts.join(' · ')}${priceChange}${suggested}${ending}${reminder}`
}

/**
 * A charge that comes back and Capi does not follow (#784, #1772), with the followed
 * subscription it probably is (#938: its bank label lost the merchant).
 */
function unfollowedLine(expense: UnfollowedExpenseDto): string {
  const hint = expense.looksLike
    ? ` · ressemble à ${thirdParty(expense.looksLike.name)} (même montant, prélevé vers le ${expense.looksLike.day} du mois) : « C'est ${expense.looksLike.name} » dans l'application, sur Abonnements`
    : ''
  return `- ${frenchDate(expense.bookingDate)} · ${thirdParty(expense.name)} · ${euros(expense.amountCents)} · ${expense.accountName} · libellé ${thirdParty(expense.rawLabel)}${hint}`
}

/** A cancelled item (`ended`): its end date and any charge after it. */
function endedLine(item: RecurringItemDto): string {
  const charged = item.chargedAfterEnd
    ? ` · prélevé après la résiliation le ${frenchDate(item.chargedAfterEnd)}, à vérifier`
    : ''
  return `- ${thirdParty(item.name)} : résilié, fin le ${frenchDate(item.endedOn)} · dernier prélèvement ${frenchDate(item.lastSeenDate)} · ${euros(item.yearlyCostCents)} / an avant la fin${charged}`
}

export const subscriptionsTool = defineTool({
  name: 'subscriptions',
  title: 'Abonnements et prélèvements à venir',
  description:
    'Recurring debits (subscriptions, fixed costs) and income: monthly, yearly cost; debits due. Prepaid: term, renewals by month for 12 months. Unconfirmed flagged; cancelled apart, late charges flagged. Unfollowed monthly charges.',
  inputSchema: {
    upcoming_days: z
      .number()
      .int()
      .min(1)
      .max(92)
      .optional()
      .describe('Days ahead for debits due. Default 31.'),
  },
  async run({ api, now }, args) {
    const [summary, items, unfollowed, year] = await Promise.all([
      api.get<RecurringSummaryDto>('/api/recurring/summary'),
      api.get<RecurringItemDto[]>('/api/recurring'),
      api.get<UnfollowedExpenseDto[]>('/api/recurring/unfollowed'),
      api.get<YearAheadDto>('/api/recurring/year-ahead'),
    ])
    const live = items.filter(
      (i) => i.active && i.status !== 'dismissed' && !i.ended,
    )
    const ended = items
      .filter((i) => i.status === 'confirmed' && i.ended)
      .sort((a, b) => (b.endedOn ?? '').localeCompare(a.endedOn ?? ''))
    const byCost = (a: RecurringItemDto, b: RecurringItemDto) =>
      b.monthlyEquivalentCents - a.monthlyEquivalentCents
    const debits = live.filter((i) => i.direction === 'debit').sort(byCost)
    const credits = live.filter((i) => i.direction === 'credit').sort(byCost)
    const { debits: d } = summary

    const lines = [
      `Prélèvements récurrents confirmés : ${d.count}, ${euros(d.monthlyCents)} / mois (${euros(d.yearlyCents)} / an).`,
      `- dont abonnements : ${d.subscriptions.count}, ${euros(d.subscriptions.monthlyCents)} / mois`,
      `- dont charges fixes : ${d.fixed.count}, ${euros(d.fixed.monthlyCents)} / mois ; montants variables : ${d.variable.count}, ${euros(d.variable.monthlyCents)} / mois`,
      `Revenus récurrents confirmés : ${summary.credits.count}, ${euros(summary.credits.monthlyCents)} / mois.`,
    ]
    if (summary.suggestedCount > 0) {
      lines.push(
        `${summary.suggestedCount} élément(s) détecté(s) à confirmer ou écarter (review_subscriptions, avec l'accord du propriétaire).`,
      )
    }

    const today = parisToday(now())
    const end = addDays(today, args.upcoming_days ?? 31)
    const upcoming = debits
      .filter(
        (i) =>
          i.nextExpectedDate &&
          i.nextExpectedDate >= today &&
          i.nextExpectedDate <= end &&
          (i.endedOn === null || i.nextExpectedDate < i.endedOn),
      )
      .sort((a, b) =>
        (a.nextExpectedDate ?? '').localeCompare(b.nextExpectedDate ?? ''),
      )
    lines.push(
      '',
      `Prélèvements attendus du ${frenchDate(today)} au ${frenchDate(end)} :`,
    )
    lines.push(
      ...(upcoming.length > 0
        ? upcoming.map(
            (i) =>
              `- ${frenchDate(i.nextExpectedDate)} · ${thirdParty(i.name)} · ${euros(i.typicalAmountCents)}${i.amountType === 'variable' ? ' (variable)' : ''}${i.termMonths === null ? '' : ` (renouvellement pour ${i.termMonths} mois)`} · ${i.accountName}${i.status === 'suggested' ? ' [non confirmé]' : ''}`,
          )
        : ['- aucun']),
    )
    lines.push(...yearAheadLines(year))
    if (debits.length > 0)
      lines.push('', 'Dépenses récurrentes :', ...debits.map(itemLine))
    if (credits.length > 0)
      lines.push('', 'Revenus récurrents :', ...credits.map(itemLine))
    if (ended.length > 0)
      lines.push(
        '',
        'Abonnements résiliés (hors totaux) :',
        ...ended.map(endedLine),
      )
    if (unfollowed.length > 0)
      lines.push(
        '',
        'Payés chaque mois, pas suivis (le propriétaire choisit dans l’application) :',
        ...unfollowed.map(unfollowedLine),
      )
    lines.push('', THIRD_PARTY_NOTE)
    return lines.join('\n')
  },
})
