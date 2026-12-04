import { z } from 'zod'
import type {
  SharedBudgetMonthDto,
  SharedBudgetsDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '../api/types.js'
import { euros, frenchDate, frenchMonth } from '../format.js'
import { MONTH_PATTERN } from './lookup.js'
import { defineTool } from './tool.js'

const STATE_LABELS: Record<SharedBudgetMonthDto['state'], string> = {
  invited: "vous êtes invité, pas encore rejoint (à faire dans l'app)",
  waiting: "en attente que l'autre rejoigne",
  joined: 'vous deux',
  alone: "l'autre est parti, l'historique reste",
}

const LINE_STATUS: Record<SharedLineDto['status'], string> = {
  under: 'dans la cible',
  warning: 'à surveiller',
  over: 'dépassé',
}

function member(m: SharedMemberMonthDto): string {
  const state =
    m.status === 'partial' && m.dataUntil
      ? ` (connu jusqu'au ${frenchDate(m.dataUntil)})`
      : m.status === 'empty' || m.status === null
        ? ' (rien encore ce mois)'
        : ''
  return `${m.name} ${euros(m.spentCents)}${state}`
}

function line(l: SharedLineDto, partner: string): string {
  const alike =
    l.comparedCents !== null && l.paceCents !== null
      ? ` · à jours égaux ${euros(l.comparedCents)} pour un rythme régulier de ${euros(l.paceCents)}`
      : ''
  const mine =
    l.categoryIds.length === 0 ? ' · aucune de vos catégories reliée' : ''
  return `- ${l.name} : ${euros(l.spentCents)} sur ${euros(l.targetCents)} (vous ${euros(l.meCents)}, ${partner} ${euros(l.partnerCents)}), reste ${euros(l.remainingCents)} — ${LINE_STATUS[l.status]}${alike}${mine}`
}

/**
 * A budget shared with a linked user (#562): per line, the target, the
 * total and each one's part. Never the other's accounts or operations.
 */
export const sharedBudgetTool = defineTool({
  name: 'shared_budget',
  title: 'Budget commun',
  description:
    "Budgets shared with another Capi user (e.g. a couple's common budget, #562): per line the monthly target, what both spent and each one's part (each member's own categories fill the lines; transfers never count, a shared expense counts once). A member whose month is partial is shown so and compared like for like. Never the other's accounts or balances. Read only: lines, categories and joining are in the app.",
  inputSchema: {
    month: z
      .string()
      .regex(MONTH_PATTERN)
      .optional()
      .describe('Calendar month YYYY-MM. Default: the current month.'),
  },
  async run({ api }, args) {
    const list = await api.get<SharedBudgetsDto>('/api/shared-budgets')
    if (list.budgets.length === 0) {
      return list.candidates.length > 0
        ? `Aucun budget commun. Possible avec : ${list.candidates.map((c) => c.name).join(', ')} (à créer dans l'app, page Budget).`
        : 'Aucun budget commun (il faut un contact relié à son compte Capi).'
    }
    const blocks: string[] = []
    for (const budget of list.budgets) {
      if (budget.state === 'invited') {
        blocks.push(`Avec ${budget.partnerName} : ${STATE_LABELS.invited}.`)
        continue
      }
      const month = await api.get<SharedBudgetMonthDto>(
        '/api/shared-budgets/month',
        { budget: budget.id, month: args.month },
      )
      const lines = [
        `Budget commun avec ${month.partnerName}, ${frenchMonth(month.month)} (${STATE_LABELS[month.state]}).`,
        `Dépensé : ${month.members.map(member).join(' · ')}.`,
      ]
      if (month.lines.length === 0) {
        lines.push('Aucune ligne pour ce mois.')
      } else {
        lines.push(
          `Total : ${euros(month.totals.spentCents)} sur ${euros(month.totals.targetCents)}, reste ${euros(month.totals.remainingCents)} · ${month.totals.overCount} dépassée(s), ${month.totals.warningCount} à surveiller.`,
          ...month.lines.map((l) => line(l, month.partnerName)),
        )
      }
      blocks.push(lines.join('\n'))
    }
    return blocks.join('\n\n')
  },
})
