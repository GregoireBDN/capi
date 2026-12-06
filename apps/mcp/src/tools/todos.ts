import type { TodoDto, TodosDto } from '../api/types.js'
import { euros, frenchDate, frenchMonth, thirdParty } from '../format.js'
import { defineTool } from './tool.js'

const s = (count: number) => (count > 1 ? 's' : '')

/**
 * One line per thing to do (#532), in French, with the tool that handles it
 * and the app page where it is done.
 */
export function todoLine(todo: TodoDto): string {
  const count = todo.count ?? 0
  switch (todo.kind) {
    case 'import':
      return todo.dataUntil
        ? `Importer un relevé : données bancaires jusqu'au ${frenchDate(todo.dataUntil)} (${todo.ageDays} jours). Outil : preview_bank_import · app : Relevés.`
        : 'Importer un relevé : aucune donnée bancaire encore. Outil : preview_bank_import · app : Relevés.'
    case 'close': {
      const missing = todo.missing ?? 0
      const before =
        missing > 0
          ? ` (${missing} compte${s(missing)} à mettre à jour avant)`
          : ''
      return `Clôturer ${frenchMonth(todo.month ?? '')}${before}. Outils : month_close_status puis close_months · app : Bilan du mois.`
    }
    case 'budget':
      return `Préparer le budget de ${frenchMonth(todo.month ?? '')}. Outils : budget_suggestions puis set_budget_targets · app : Budget.`
    case 'review':
      return `${count} opération${s(count)} à revoir. Outil : review_queue · app : Mouvements, « À revoir ».`
    case 'repayment':
      return `${count} remboursement${s(count)} à lier (${count > 1 ? 'dont ' : ''}${thirdParty(todo.contactName)}, ${euros(todo.amountCents ?? 0)}). Outils : review_queue puis link_repayment · app : Mouvements, « À revoir ».`
    case 'renewal':
      return `${thirdParty(todo.name)} se renouvelle le ${frenchDate(todo.renewalDate)} : renouveler ou résilier. Outil : subscriptions · app : Abonnements.`
    case 'subscriptions':
      return `${count} abonnement${s(count)} détecté${s(count)} à confirmer ou écarter. Outil : review_subscriptions · app : Abonnements.`
    case 'values':
      return `${count} placement${s(count)} à mettre à jour (valeur ancienne). Outils : list_investment_accounts puis add_investment_snapshots · app : Comptes.`
    case 'balances':
      return `${count} solde${s(count)} à mettre à jour (comptes « Solde seul », sans import). App : Patrimoine, « Mes soldes ».`
  }
}

export const todoListTool = defineTool({
  name: 'todo_list',
  title: 'À faire',
  description:
    'The dashboard’s « À faire », most pressing first (import, month close or budget, review, repayments, renewals, subscriptions, investments, balances), each with its tool.',
  inputSchema: {},
  async run({ api }) {
    const data = await api.get<TodosDto>('/api/dashboard/todos')
    if (data.todos.length === 0)
      return `Rien à faire au ${frenchDate(data.today)} : tout est à jour.`
    return [
      `À faire au ${frenchDate(data.today)} :`,
      ...data.todos.map((todo, index) => `${index + 1}. ${todoLine(todo)}`),
    ].join('\n')
  },
})
