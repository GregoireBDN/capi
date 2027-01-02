import type { TodoDto, TodosDto } from '../api/types.js'
import { euros, frenchDate, frenchMonth, thirdParty } from '../format.js'
import { defineTool } from './tool.js'

const s = (count: number) => (count > 1 ? 's' : '')

/** The items that are a count, one sentence each. */
const COUNTED: Partial<Record<TodoDto['kind'], (count: number) => string>> = {
  review: (count) =>
    `${count} opération${s(count)} à revoir. Outil : review_queue · app : Mouvements, « À revoir ».`,
  capture: (count) =>
    `${count} paiement${s(count)} noté${s(count)} sur le téléphone à confirmer. Outils : review_queue puis categorize_transactions · app : À faire, « Paiements notés ».`,
  subscriptions: (count) =>
    `${count} abonnement${s(count)} détecté${s(count)} à confirmer ou écarter. Outil : review_subscriptions · app : Abonnements.`,
  dividends: (count) =>
    `${count} dividende${s(count)} trouvé${s(count)} à confirmer ou écarter. App : À faire.`,
  values: (count) =>
    `${count} placement${s(count)} à mettre à jour (valeur ancienne). Outils : list_investment_accounts puis add_investment_snapshots · app : Comptes.`,
  balances: (count) =>
    `${count} solde${s(count)} à mettre à jour (comptes « Solde seul », sans import). App : Patrimoine, « Mes soldes ».`,
}

function importLine(todo: TodoDto): string {
  return todo.dataUntil
    ? `Importer un relevé : données bancaires jusqu'au ${frenchDate(todo.dataUntil)} (${todo.ageDays} jours). Outil : preview_bank_import · app : Relevés.`
    : 'Importer un relevé : aucune donnée bancaire encore. Outil : preview_bank_import · app : Relevés.'
}

function consentLine(todo: TodoDto): string {
  return todo.ended
    ? `Connexion à la banque ${thirdParty(todo.name)} terminée : ses comptes ne sont plus lus. App : Relevés, « Renouveler ».`
    : `Connexion à la banque ${thirdParty(todo.name)} à renouveler avant le ${frenchDate(todo.endsOn)}. App : Relevés, « Renouveler ».`
}

/**
 * One line per thing to do (#532), in French, with the tool that handles it
 * and the app page where it is done.
 */
export function todoLine(todo: TodoDto): string {
  const count = todo.count ?? 0
  const counted = COUNTED[todo.kind]
  if (counted) return counted(count)
  switch (todo.kind) {
    case 'import':
      return importLine(todo)
    case 'bank_consent':
      return consentLine(todo)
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
    case 'repayment':
      return `${count} remboursement${s(count)} à lier (${count > 1 ? 'dont ' : ''}${thirdParty(todo.contactName)}, ${euros(todo.amountCents ?? 0)}). Outils : review_queue puis link_repayment · app : Mouvements, « À revoir ».`
    case 'renewal':
      return `${thirdParty(todo.name)} se renouvelle le ${frenchDate(todo.renewalDate)} : renouveler ou résilier. Outil : subscriptions · app : Abonnements.`
    default:
      // Every counted kind is in `COUNTED`.
      return `${count} élément${s(count)} à traiter (${todo.kind}).`
  }
}

export const todoListTool = defineTool({
  name: 'todo_list',
  title: 'À faire',
  description:
    'The dashboard’s « À faire », in order (balances, bank, import, review, payments captured on the phone, repayments, renewals, subscriptions, investments, month close or budget), each with its tool.',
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
