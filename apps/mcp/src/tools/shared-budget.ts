import type { ApiClient } from '../api/client.js'
import type {
  SharedBudgetMonthDto,
  SharedBudgetsDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '../api/types.js'
import { euros, frenchDate, frenchMonth, thirdParty } from '../format.js'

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
  return `${thirdParty(m.name)} ${euros(m.spentCents)}${state}`
}

function line(l: SharedLineDto, partner: string): string {
  const alike =
    l.comparedCents !== null && l.paceCents !== null
      ? ` · à jours égaux ${euros(l.comparedCents)} pour un rythme régulier de ${euros(l.paceCents)}`
      : ''
  const mine =
    l.categoryIds.length === 0 ? ' · aucune de vos catégories reliée' : ''
  return `- ${thirdParty(l.name)} : ${euros(l.spentCents)} sur ${euros(l.targetCents)} (vous ${euros(l.meCents)}, ${partner} ${euros(l.partnerCents)}), reste ${euros(l.remainingCents)} — ${LINE_STATUS[l.status]}${alike}${mine}`
}

/**
 * The budgets shared with a linked user (#562), for budget_status: per line
 * the target, the total and each one's part. Never the other's accounts or
 * operations. Null when there is none.
 */
export async function sharedBudgetsText(
  api: ApiClient,
  month: string | undefined,
): Promise<string | null> {
  const list = await api.get<SharedBudgetsDto>('/api/shared-budgets')
  if (list.budgets.length === 0) return null
  const blocks: string[] = []
  for (const budget of list.budgets) {
    if (budget.state === 'invited') {
      blocks.push(
        `Avec ${thirdParty(budget.partnerName)} : ${STATE_LABELS.invited}.`,
      )
      continue
    }
    const data = await api.get<SharedBudgetMonthDto>(
      '/api/shared-budgets/month',
      { budget: budget.id, month },
    )
    const lines = [
      `Budget commun avec ${thirdParty(data.partnerName)}, ${frenchMonth(data.month)} (${STATE_LABELS[data.state]}). Une catégorie reliée au commun n'y compte qu'une fois.`,
      `Dépensé : ${data.members.map(member).join(' · ')}.`,
    ]
    if (data.lines.length === 0) {
      lines.push('Aucune ligne pour ce mois.')
    } else {
      lines.push(
        `Total : ${euros(data.totals.spentCents)} sur ${euros(data.totals.targetCents)}, reste ${euros(data.totals.remainingCents)} · ${data.totals.overCount} dépassée(s), ${data.totals.warningCount} à surveiller.`,
        ...data.lines.map((l) => line(l, thirdParty(data.partnerName))),
      )
    }
    blocks.push(lines.join('\n'))
  }
  return blocks.join('\n\n')
}
