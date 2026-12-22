import { z } from 'zod'
import type {
  BudgetSuggestionsDto,
  MonthCloseDto,
  MonthCloseStep,
  RepaymentSuggestionDto,
  TransactionDto,
  TransactionListDto,
} from '../api/types.js'
import {
  addMonths,
  euros,
  frenchDate,
  frenchMonth,
  ofMonth,
  parisToday,
  periodNote,
  signedEuros,
  THIRD_PARTY_NOTE,
  thirdParty,
} from '../format.js'
import { ACCOUNT_TYPE_LABELS } from './labels.js'
import { capturedGroup, loadCaptured } from './captured.js'
import { MONTH_PATTERN } from './lookup.js'
import { defineTool } from './tool.js'
import { transactionLine } from './transactions.js'

export const STEP_LABELS: Record<MonthCloseStep, string> = {
  imports: 'Relevés importés',
  review_queue: 'Opérations à revoir',
  recurring: 'Abonnements et charges fixes',
  budget: 'Budget',
  savings: 'Épargne',
  investments: 'Valeurs des placements',
  close: 'Clôture',
}

export const monthCloseStatusTool = defineTool({
  name: 'month_close_status',
  title: 'Bilan du mois : étapes',
  description:
    'Steps of « Bilan du mois » (default: the previous month) and what is left in each: statements, review queue, subscriptions and price changes, budget, savings and envelopes, investment values, close.',
  inputSchema: {
    month: z
      .string()
      .regex(MONTH_PATTERN)
      .optional()
      .describe('YYYY-MM. Default: the previous month.'),
  },
  async run({ api, now }, args) {
    const month = args.month ?? addMonths(parisToday(now()).slice(0, 7), -1)
    const close = await api.get<MonthCloseDto>(`/api/month-close/${month}`)
    const done = new Map(close.steps.map((s) => [s.key, s.done]))
    const mark = (key: MonthCloseStep) =>
      `${done.get(key) ? '✓' : '✗'} ${STEP_LABELS[key]}`
    const lines = [
      `Bilan ${ofMonth(close.month)} : ${close.status === 'closed' ? `clôturé le ${frenchDate(close.closedAt)}` : 'ouvert'}${close.status === 'open' && !close.closable ? ' (pas encore clôturable : le mois n’est pas fini)' : ''}.`,
      periodNote(close.period),
      `Étapes faites : ${close.steps.filter((s) => s.done).length}/${close.steps.length}.`,
      '',
      mark('imports'),
    ]
    const late = close.imports.accounts.filter((a) => !a.upToDate)
    for (const a of late) {
      lines.push(
        `  - ${a.name} (${ACCOUNT_TYPE_LABELS[a.type]}) : ${a.lastDate ? `données jusqu'au ${frenchDate(a.lastDate)}, ${a.missingDays} jour(s) manquant(s)` : 'aucune donnée'}`,
      )
    }
    for (const g of close.imports.gaps) {
      lines.push(
        `  - Trou dans le solde de ${g.accountName} entre le ${frenchDate(g.fromDate)} et le ${frenchDate(g.toDate)} : écart ${signedEuros(g.differenceCents)}`,
      )
    }
    lines.push(
      mark('review_queue'),
      ...(close.reviewQueue.count > 0
        ? [
            `  - ${close.reviewQueue.count} opération(s) du mois à revoir (review_queue).`,
          ]
        : []),
      mark('recurring'),
      ...(close.recurring.suggestedCount > 0
        ? [
            `  - ${close.recurring.suggestedCount} abonnement(s) détecté(s) à confirmer ou ignorer dans l'application.`,
          ]
        : []),
      ...close.recurring.chargedAfterEnd.map(
        (c) =>
          `  - ${thirdParty(c.name)} : résilié à partir du ${frenchDate(c.endedOn)}, mais prélevé de ${euros(c.amountCents)} le ${frenchDate(c.chargedOn)} (résiliation à vérifier).`,
      ),
      ...close.recurring.priceChanges.map(
        (p) =>
          `  - ${thirdParty(p.name)} : ${p.previousAmountCents === null ? 'n/c' : euros(Math.abs(p.previousAmountCents))} → ${euros(Math.abs(p.latestAmountCents))} le ${frenchDate(p.priceChangedOn)}`,
      ),
      mark('budget'),
      close.budget.budgetCount > 0
        ? `  - ${euros(close.budget.spentCents)} dépensés sur ${euros(close.budget.targetCents)} (reste ${signedEuros(close.budget.remainingCents)}), hors budget ${euros(close.budget.unbudgetedCents)}.`
        : '  - Aucun budget pour ce mois.',
      mark('savings'),
      `  - Épargné ${signedEuros(close.savings.netCents)}${close.savings.targetCents !== null ? ` pour un objectif de ${euros(close.savings.targetCents)}` : ''}.`,
      ...close.savings.envelopes.map(
        (e) =>
          `  - Enveloppe ${e.name} : ${euros(e.totalCents)}${e.targetCents === null ? '' : ` / ${euros(e.targetCents)}`}${e.reached ? ' (atteint)' : ''}`,
      ),
      mark('investments'),
      ...close.investments.accounts.map(
        (a) =>
          `  - ${a.name} (${ACCOUNT_TYPE_LABELS[a.type]}) : pas de valeur à la fin du mois (dernière ${a.lastDate ? `au ${frenchDate(a.lastDate)}` : 'jamais'}), à mettre à jour dans l'application.`,
      ),
      // An estimate never blocks the step (#939).
      ...close.investments.estimated.map(
        (a) =>
          `  - ${a.name} (${ACCOUNT_TYPE_LABELS[a.type]}) : valeur estimée ${euros(a.valueCents)} (aucun relevé ce mois-ci ; un relevé la remplace).`,
      ),
      mark('close'),
    )
    if (close.acknowledged.length > 0) {
      lines.push(
        `Étapes cochées : ${close.acknowledged.map((k) => STEP_LABELS[k]).join(', ')}.`,
      )
    }
    if (close.notes) lines.push(`Notes : ${close.notes}`)
    if (close.changes.length > 0) {
      lines.push(
        `${close.changes.length} chiffre(s) du rapport ont changé depuis la clôture.`,
      )
    }
    return lines.join('\n')
  },
})

/** « Remboursement de Camille ? » (#526): the transfer and what it would settle. */
function repaymentSuggestionLine(s: RepaymentSuggestionDto): string {
  const from = s.direction === 'owed_to_me' ? 'de' : 'à'
  const items = s.links
    .map((l) => `${l.receivableId} (${euros(l.amountCents)})`)
    .join(', ')
  return `- ${frenchDate(s.bookingDate)} · ${thirdParty(s.label)} · ${signedEuros(s.amountCents)} : remboursement ${from} ${thirdParty(s.contactName)} ? id ${s.transactionId} · éléments : ${items}`
}

/** A review row, with « Prépayé 12 mois ? » when the API offers it (#439). */
function reviewLine(t: TransactionDto): string {
  const p = t.prepaidSuggestion
  if (!p) return transactionLine(t)
  const earlier = p.earlierOn
    ? `, déjà débité le ${frenchDate(p.earlierOn)}`
    : ''
  return `${transactionLine(t)}\n  Prépayé ${p.termMonths} mois ?${earlier} (à déclarer dans l’application)`
}

export const reviewQueueTool = defineTool({
  name: 'review_queue',
  title: 'Opérations à revoir',
  description:
    '« À confirmer » (payments noted on the phone), likely repayments (link_repayment, ask the owner first), then uncategorized or flagged transactions, with ids (categorize_transactions); « Prépayé 12 mois ? »: in the app.',
  inputSchema: {
    month: z
      .string()
      .regex(MONTH_PATTERN)
      .optional()
      .describe('Only this month, YYYY-MM. Default: every month.'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe('Rows, default 50.'),
  },
  async run({ api }, args) {
    const limit = args.limit ?? 50
    const captured = await loadCaptured(api, args.month)
    const [list, allSuggestions] = await Promise.all([
      api.get<TransactionListDto>('/api/transactions', {
        needsReview: true,
        month: args.month,
        // Room for the captured lines taken out of the page below.
        limit: Math.min(100, limit + captured.length),
      }),
      api.get<RepaymentSuggestionDto[]>('/api/receivables/suggestions'),
    ])
    const suggestions = args.month
      ? allSuggestions.filter((s) => s.bookingDate.startsWith(args.month ?? ''))
      : allSuggestions
    const scope = args.month ? ` en ${frenchMonth(args.month)}` : ''
    const lines = await capturedGroup(api, captured, scope)
    // A captured line without a category is « à revoir » too: said once.
    const waiting = new Set(captured.map((line) => line.id))
    const others = list.items.filter((t) => !waiting.has(t.id))
    const total = list.total - (list.items.length - others.length)
    const items = others.slice(0, limit)
    if (suggestions.length > 0) {
      lines.push(
        `${suggestions.length} remboursement(s) à confirmer${scope} (link_repayment avec l’id du virement et ces éléments) :`,
        ...suggestions.map(repaymentSuggestionLine),
      )
    }
    if (total === 0) {
      lines.push(`Aucune opération à revoir${scope}.`)
      if (lines.length > 1) lines.push(THIRD_PARTY_NOTE)
      return lines.join('\n')
    }
    lines.push(
      `${total} opération(s) à revoir${scope}${items.length < total ? `, les ${items.length} plus récentes` : ''} :`,
      ...items.map(reviewLine),
      'Dans l’application : Opérations, filtre « À revoir ».',
      THIRD_PARTY_NOTE,
    )
    return lines.join('\n')
  },
})

export const budgetSuggestionsTool = defineTool({
  name: 'budget_suggestions',
  title: 'Suggestions de budget',
  description:
    'Suggested monthly target per expense category: average of the full months before, one-offs excluded, to the euro, beside the current target. Saves nothing.',
  inputSchema: {
    month: z
      .string()
      .regex(MONTH_PATTERN)
      .optional()
      .describe(
        'Month the targets are for, YYYY-MM. Default: the current month.',
      ),
    months: z
      .number()
      .int()
      .min(1)
      .max(12)
      .optional()
      .describe('Full months averaged before it, default 3.'),
  },
  async run({ api }, args) {
    const data = await api.send<BudgetSuggestionsDto>(
      'POST',
      '/api/budgets/suggest',
      undefined,
      { month: args.month, months: args.months },
    )
    if (data.items.length === 0) {
      return `Pas assez de mois complets avant ${frenchMonth(data.month)} pour suggérer des cibles.`
    }
    const first = data.months[0]
    const last = data.months[data.months.length - 1]
    return [
      `Cibles suggérées pour ${frenchMonth(data.month)} (moyenne de ${first ? frenchMonth(first) : ''} à ${last ? frenchMonth(last) : ''}, ${data.monthsWithData} mois avec des données, hors exceptionnel) :`,
      ...data.items.map(
        (i) =>
          `- ${i.name} (${i.slug}) : ${euros(i.suggestedCents)} (moyenne ${euros(i.averageCents)}) · cible actuelle ${i.currentTargetCents === null ? 'aucune' : euros(i.currentTargetCents)}`,
      ),
    ].join('\n')
  },
})
