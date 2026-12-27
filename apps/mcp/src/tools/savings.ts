import { z } from 'zod'
import type {
  EnvelopeEstimateDto,
  SetEstimateDto,
  AccountDto,
  EnvelopeOfferDto,
  EnvelopeOffersDto,
  EnvelopeSummaryDto,
  InvestmentAccountSummaryDto,
  InvestmentFlowsDto,
  InvestmentMovementsDto,
  MonthFlowDto,
  ReservesDto,
  SavingsOverviewDto,
} from '../api/types.js'
import {
  euros,
  eurosOrUnknown,
  frenchDate,
  frenchMonth,
  percent,
  periodNote,
  shortMonth,
  signedEuros,
  table,
  thirdParty,
} from '../format.js'
import { ACCOUNT_TYPE_LABELS } from './labels.js'
import { listAccounts } from './lookup.js'
import type { ApiClient } from '../api/client.js'
import { getUnlessOff } from '../api/modules.js'
import { reserveLines } from './reserves.js'
import { defineTool } from './tool.js'

export function flowLine(flow: MonthFlowDto): string {
  return `revenus ${euros(flow.incomeCents)}, dépenses ${euros(flow.expenseCents)}, épargné ${signedEuros(flow.netCents)} (taux d'épargne ${percent(flow.savingsRate)})`
}

function investmentLine(a: InvestmentAccountSummaryDto): string {
  const gain =
    a.gainCents === null
      ? ''
      : `, résultat ${signedEuros(a.gainCents)} (${percent(a.returnRate)})`
  const stale = a.stale ? ' — valeur pas à jour' : ''
  const linked =
    a.linkedTransfersCount > 0 ? ` + ${a.linkedTransfersCount} lié(s)` : ''
  const source =
    a.contributionsSource === 'links'
      ? ` (d'après ${a.linkedTransfersCount} virement(s) lié(s))`
      : a.contributionsSource === 'base'
        ? ` (montant saisi${linked})`
        : a.contributionsSource === 'typed'
          ? ` (saisi sur un relevé${linked})`
          : a.contributionsSource === 'coins'
            ? ' (coût des cryptos détenues)'
            : ''
  const later =
    a.linkedAfterValueCents === 0
      ? ''
      : `, ${signedEuros(a.linkedAfterValueCents)} versés depuis cette valeur`
  const estimated = a.valueEstimated ? ' (estimé)' : ''
  return `- ${a.name} (${ACCOUNT_TYPE_LABELS[a.type]}) : ${eurosOrUnknown(a.valueCents)}${estimated} au ${frenchDate(a.valueDate)}, investi ${eurosOrUnknown(a.contributionsCents)}${source}${gain}${later}${stale}`
}

/**
 * Coins moved between an exchange and the owner's other crypto accounts
 * (#296): per route, how many and what they cost (average cost).
 */
function cryptoMovementLines(movements: InvestmentMovementsDto): string[] {
  const routes = new Map<
    string,
    { count: number; costCents: number; unknown: number }
  >()
  let unlinked = 0
  for (const m of movements.items) {
    if (m.source !== 'crypto') continue
    if (m.from === null || m.to === null) {
      unlinked++
      continue
    }
    const key = `${m.from.name} → ${m.to.name}`
    const route = routes.get(key) ?? { count: 0, costCents: 0, unknown: 0 }
    route.count++
    if (m.amountCents === null) route.unknown++
    else route.costCents += m.amountCents
    routes.set(key, route)
  }
  if (routes.size === 0 && unlinked === 0) return []
  return [
    `Cryptos envoyées entre vos comptes du ${frenchDate(movements.from)} au ${frenchDate(movements.to)} (le coût d'achat moyen suit les cryptos et devient l'investi du compte qui les reçoit) :`,
    ...[...routes.entries()].map(
      ([key, r]) =>
        `- ${key} : ${r.count} mouvement(s), coût ${euros(r.costCents)}${r.unknown > 0 ? ` (${r.unknown} au coût inconnu)` : ''}`,
    ),
    ...(unlinked > 0
      ? [
          `- ${unlinked} retrait(s) ou dépôt(s) sans compte lié : à lier dans l'application (page de la plateforme).`,
        ]
      : []),
  ]
}

/** Where the invested money went (#296): linked transfers per account and month. */
function investmentFlowLines(flows: InvestmentFlowsDto): string[] {
  if (flows.accounts.length === 0) {
    return [
      `Virements liés aux placements du ${frenchDate(flows.from)} au ${frenchDate(flows.to)} : aucun (un virement se lie à son placement dans l'application, « Vers », ou par une règle).`,
    ]
  }
  const names = new Map(flows.accounts.map((a) => [a.accountId, a.name]))
  return [
    `Où est allé l'argent investi du ${frenchDate(flows.from)} au ${frenchDate(flows.to)} : ${signedEuros(flows.netCents)} nets (mis de côté ${euros(flows.depositsCents)}, retiré ${euros(flows.withdrawalsCents)}).`,
    ...flows.accounts.map(
      (a) =>
        `- ${a.name} (${ACCOUNT_TYPE_LABELS[a.type]}) : ${signedEuros(a.netCents)} en ${a.count} virement(s)${a.withdrawalsCents > 0 ? `, dont ${euros(a.withdrawalsCents)} retirés` : ''}`,
    ),
    table(
      ['Mois', 'Net', 'Placements'],
      flows.months.map((m) => [
        shortMonth(m.month),
        signedEuros(m.netCents),
        m.accounts
          .map(
            (a) =>
              `${names.get(a.accountId) ?? '?'} ${signedEuros(a.netCents)}`,
          )
          .join(', '),
      ]),
    ),
  ]
}

/**
 * « À ranger » (#537): what the app offers to put in envelopes. Nothing is
 * attached without the owner; Claude only shows them, and attaches an
 * expense or a transfer out with add_to_envelope once the owner agrees.
 */
function offerLines(
  offers: EnvelopeOffersDto,
  accounts: AccountDto[],
): string[] {
  const total =
    offers.savings.length + offers.transfers.length + offers.expenses.length
  if (total === 0) return ['À ranger : rien.']
  const name = (id: string | null) =>
    accounts.find((a) => a.id === id)?.name ?? '?'
  const line = (
    what: string,
    o: EnvelopeOfferDto,
    choices: string,
    withId: boolean,
  ) => {
    const t = o.transaction
    const to = t.counterpartAccountId
      ? ` → ${name(t.counterpartAccountId)}`
      : ''
    return `- ${what} : ${frenchDate(t.bookingDate)} · ${signedEuros(t.amountCents)} · ${thirdParty(t.label)} · ${name(t.accountId)}${to} · ${choices}${withId ? ` · id ${t.transactionId}` : ''}`
  }
  const holds = (o: EnvelopeOfferDto) =>
    o.envelopes
      .map((e) => `${e.name} (${euros(e.amountCents)} sur ce compte)`)
      .join(' ou ')
  return [
    `À ranger (${total}, à proposer au propriétaire ; une dépense ou un virement se range avec add_to_envelope et son id, une épargne se répartit dans l'application) :`,
    ...offers.expenses.map((o) => line('Dépense', o, holds(o), true)),
    ...offers.transfers.map((o) => line('Virement', o, holds(o), true)),
    ...offers.savings.map((o) =>
      line(
        'Épargne à répartir',
        o,
        `selon la clé : ${o.envelopes.map((e) => `${e.name} ${euros(e.amountCents)}`).join(', ')}`,
        false,
      ),
    ),
  ]
}

/** An envelope's estimate (#940): each line, then the margin. */
export function estimateText(estimate: EnvelopeEstimateDto): string {
  const lines = estimate.lines.map(
    (l) =>
      `${thirdParty(l.label)} ${euros(l.amountCents)}${l.paidCents > 0 ? ` (déjà payé ${euros(l.paidCents)})` : ''}`,
  )
  if (estimate.marginBp !== null) {
    lines.push(
      `marge ${estimate.marginBp / 100} % ${euros(estimate.marginCents)}`,
    )
  }
  return `${lines.join(', ')} (total ${euros(estimate.totalCents)})`
}

/** What the envelopes module adds: each null while it is off. */
interface EnvelopeParts {
  envelopes: EnvelopeSummaryDto[] | null
  offers: EnvelopeOffersDto | null
  /** The plan over the envelopes (« Réserves », #1571). */
  reserves: ReservesDto | null
}

async function envelopeParts(api: ApiClient): Promise<EnvelopeParts> {
  const [envelopes, offers, reserves] = await Promise.all([
    getUnlessOff<EnvelopeSummaryDto[] | null>(api, '/api/envelopes', {
      fallback: null,
    }),
    getUnlessOff<EnvelopeOffersDto | null>(api, '/api/envelopes/offers', {
      fallback: null,
    }),
    getUnlessOff<ReservesDto | null>(api, '/api/reserves', { fallback: null }),
  ])
  return { envelopes, offers, reserves }
}

/**
 * What the investments and envelopes modules add (#982): each part null
 * while its module is off, then left out.
 */
function moduleParts(api: ApiClient, months: number | undefined) {
  return Promise.all([
    getUnlessOff<InvestmentFlowsDto | null>(api, '/api/investments/flows', {
      fallback: null,
      query: { months },
    }),
    getUnlessOff<InvestmentMovementsDto | null>(
      api,
      '/api/investments/movements',
      { fallback: null, query: { months } },
    ),
    envelopeParts(api),
  ])
}

/**
 * The envelopes, where to fill them from and their plan; nothing while the
 * module is off (#982): the plan is made of envelopes, so it goes with them.
 */
function envelopeSection(
  { envelopes, offers, reserves }: EnvelopeParts,
  accounts: AccountDto[],
): string[] {
  if (!envelopes) return []
  return [
    '',
    envelopes.length === 0
      ? 'Enveloppes : aucune.'
      : `Enveloppes (argent mis de côté, déjà compté dans les soldes) : ${euros(envelopes.reduce((sum, e) => sum + e.totalCents, 0))}.`,
    ...envelopes.map(envelopeLine),
    ...(envelopes.length === 0 || !offers ? [] : offerLines(offers, accounts)),
    ...reserveLines(reserves),
  ]
}

/** What an estimate gives, as the API will count it. */
export function estimatePreview(body: SetEstimateDto): string {
  if (body.lines.length === 0) {
    return 'Sans estimation : l’objectif reste tel quel, à changer dans l’application.'
  }
  const sum = body.lines.reduce((s, l) => s + l.amountCents, 0)
  const marginCents = Math.round((sum * (body.marginBp ?? 0)) / 10_000)
  return `Estimation : ${estimateText({
    lines: body.lines.map((l, i) => ({
      id: String(i),
      label: l.label,
      icon: null,
      amountCents: l.amountCents,
      paidCents: 0,
      payments: [],
    })),
    marginBp: body.marginBp ?? null,
    marginCents,
    totalCents: sum + marginCents,
    paidCents: 0,
    paidOutsideCents: 0,
  })} = objectif`
}

/** An envelope (#429): what it holds, where, and what is still needed. */
export function envelopeLine(envelope: EnvelopeSummaryDto): string {
  const plan = envelope.plan
  const parts = [
    envelope.targetCents === null
      ? `${euros(envelope.totalCents)} (sans montant visé)`
      : `${euros(envelope.totalCents)} sur ${euros(envelope.targetCents)} (${percent(plan.progressRatio ?? 0)})`,
  ]
  if (envelope.accounts.length > 0) {
    parts.push(
      envelope.accounts
        .map((a) => `${a.accountName} ${euros(a.amountCents)}`)
        .join(', '),
    )
  }
  if (envelope.paidCents !== 0) {
    parts.push(`a payé ${euros(envelope.paidCents)}`)
  }
  if (envelope.dueDate !== null) {
    parts.push(
      plan.targetDatePassed
        ? `échéance passée (${frenchDate(envelope.dueDate)}) : le reste peut retourner à « libre »`
        : `pour le ${frenchDate(envelope.dueDate)}`,
    )
  }
  if (plan.reached) parts.push('montant atteint')
  else if (plan.requiredMonthlyCents !== null && plan.monthsLeft !== null) {
    parts.push(
      `${euros(plan.requiredMonthlyCents)} par mois pendant ${plan.monthsLeft} mois`,
    )
  } else if (plan.remainingCents !== null) {
    parts.push(`il manque ${euros(plan.remainingCents)}`)
  }
  if (envelope.accounts.some((a) => a.amountCents < 0)) {
    parts.push('sous zéro sur un compte')
  }
  if (envelope.estimate)
    parts.push(`estimation : ${estimateText(envelope.estimate)}`)
  return `- ${envelope.name} : ${parts.join(' · ')}`
}

export const savingsTool = defineTool({
  name: 'savings_and_goals',
  title: 'Épargne et enveloppes',
  description:
    '« Épargné » per month vs « Cible », averages; « Mis de côté »; « Livrets et placements » (invested, value, gain); where invested money went; envelopes per account, paid, monthly need; « À ranger » offers, ids; « Réserves »: order, share, full month.',
  inputSchema: {
    months: z
      .number()
      .int()
      .min(1)
      .max(60)
      .optional()
      .describe('Months shown, up to the current one. Default 12.'),
  },
  async run({ api }, args) {
    const [overview, [flows, movements, envelopeData], accounts] =
      await Promise.all([
        api.get<SavingsOverviewDto>('/api/savings/overview', {
          months: args.months,
        }),
        moduleParts(api, args.months),
        listAccounts(api),
      ])
    const { stock, averages } = overview
    const lines = [
      `Épargné en ${frenchMonth(overview.period.month)} : ${flowLine(overview.current)}.`,
      periodNote(overview.period),
      `${frenchMonth(overview.previous.month)} sur la même période : ${flowLine(overview.previous)}.`,
      `Mis de côté en ${frenchMonth(overview.period.month)} : ${signedEuros(overview.moved.totalCents)} (livrets ${signedEuros(overview.moved.toSavingsCents)}, placements ${signedEuros(overview.moved.toInvestmentsCents)}).`,
    ]
    if (overview.monthlyTargetCents !== null) {
      lines.push(
        `Cible : ${euros(overview.monthlyTargetCents)} par mois${overview.period.status === 'complete' ? ` (écart ${signedEuros(overview.current.netCents - overview.monthlyTargetCents)})` : ''}.`,
      )
    }
    // 3, 6 and 12 months: with a short history they cover the same months.
    const windows = averages.filter(
      (a, i) =>
        a.monthCount > 0 &&
        averages.findIndex((b) => b.from === a.from && b.to === a.to) === i,
    )
    if (windows.length > 0) {
      lines.push(
        '',
        'Moyennes par mois (mois complets) :',
        ...windows.map(
          (a) =>
            `- ${a.monthCount} mois${a.from && a.to ? ` (${shortMonth(a.from)} à ${shortMonth(a.to)})` : ''} : revenus ${eurosOrUnknown(a.incomeCents)}, dépenses ${eurosOrUnknown(a.expenseCents)}, épargné ${eurosOrUnknown(a.netCents)} (hors exceptionnel ${eurosOrUnknown(a.netExcludingOneOffsCents)}), mis de côté ${eurosOrUnknown(a.movedCents)}, taux ${percent(a.savingsRate)}`,
        ),
      )
    }
    lines.push(
      '',
      `Livrets et placements : ${euros(stock.totalCents)}${stock.gainCents === null ? '' : ` (dont résultat des placements ${signedEuros(stock.gainCents)})`}.`,
      `Livrets : ${euros(stock.cash.totalCents)}`,
      ...stock.cash.accounts.map(
        (a) =>
          `- ${a.name} : ${a.balanceCents === null ? 'solde inconnu' : `${euros(a.balanceCents)} au ${frenchDate(a.balanceDate)}`}`,
      ),
      `Placements : ${euros(stock.investments.totals.valueCents)}, investi ${eurosOrUnknown(stock.investments.totals.contributionsCents)}, résultat ${eurosOrUnknown(stock.investments.totals.gainCents)} (${percent(stock.investments.totals.returnRate)})`,
      ...stock.investments.accounts.map(investmentLine),
      '',
      ...(flows ? investmentFlowLines(flows) : []),
      ...(movements ? cryptoMovementLines(movements) : []),
      '',
      table(
        ['Mois', 'Revenus', 'Dépenses', 'Épargné', 'Taux', 'Mis de côté'],
        overview.months.map((m) => [
          `${shortMonth(m.month)}${m.complete ? '' : ' (en cours)'}`,
          euros(m.incomeCents),
          euros(m.expenseCents),
          signedEuros(m.netCents),
          percent(m.savingsRate),
          euros(m.movedCents),
        ]),
      ),
    )
    lines.push(...envelopeSection(envelopeData, accounts))
    return lines.join('\n')
  },
})
