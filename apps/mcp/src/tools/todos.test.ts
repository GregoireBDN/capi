// « À faire » (#532): todo_list reads GET /api/dashboard/todos, the list the
// dashboard shows, and names the tool and the app page of each item.
// Synthetic names and amounts only.
import { describe, expect, it } from 'vitest'
import type { TodosDto } from '../api/types.js'
import { connect } from '../test/mock-api.js'
import { todoLine } from './todos.js'

const data: TodosDto = {
  today: '2026-11-21',
  todos: [
    { kind: 'import', dataUntil: '2026-11-11', ageDays: 10 },
    { kind: 'close', month: '2026-10', missing: 1 },
    { kind: 'review', count: 7 },
    { kind: 'repayment', count: 2, contactName: 'Camille', amountCents: 2_400 },
    {
      kind: 'renewal',
      id: '30000000-0000-4000-8000-000000000002',
      name: 'Antivirus test',
      renewalDate: '2026-12-02',
    },
    { kind: 'subscriptions', count: 1 },
    { kind: 'dividends', count: 2 },
    { kind: 'values', count: 3 },
  ],
}

describe('todo_list', () => {
  it('lists the same items as the dashboard, in its order', async () => {
    const { call, calls, writes } = await connect({
      'GET /api/dashboard/todos': data,
    })
    const { text, isError } = await call('todo_list')
    expect(isError).toBe(false)
    expect(calls[0]?.url.pathname).toBe('/api/dashboard/todos')
    expect(text.split('\n')).toEqual([
      'À faire au 21/11/2026 :',
      "1. Importer un relevé : données bancaires jusqu'au 11/11/2026 (10 jours). Outil : preview_bank_import · app : Relevés.",
      '2. Clôturer octobre 2026 (1 compte à mettre à jour avant). Outils : month_close_status puis close_months · app : Bilan du mois.',
      '3. 7 opérations à revoir. Outil : review_queue · app : Mouvements, « À revoir ».',
      expect.stringMatching(
        /^4\. 2 remboursements à lier \(dont « Camille », 24,00\s€\)\. Outils : review_queue puis link_repayment/,
      ),
      '5. « Antivirus test » se renouvelle le 02/12/2026 : renouveler ou résilier. Outil : subscriptions · app : Abonnements.',
      '6. 1 abonnement détecté à confirmer ou écarter. Outil : review_subscriptions · app : Abonnements.',
      '7. 2 dividendes trouvés à confirmer ou écarter. App : À faire.',
      '8. 3 placements à mettre à jour (valeur ancienne). Outils : list_investment_accounts puis add_investment_snapshots · app : Comptes.',
    ])
    expect(writes()).toEqual([])
  })

  it('says when all is done', async () => {
    const { call } = await connect({
      'GET /api/dashboard/todos': { today: '2026-11-21', todos: [] },
    })
    const { text } = await call('todo_list')
    expect(text).toBe('Rien à faire au 21/11/2026 : tout est à jour.')
  })

  it('names the payments captured on the phone (#1017)', () => {
    expect(todoLine({ kind: 'capture', count: 2 })).toBe(
      '2 paiements notés sur le téléphone à confirmer. Outils : review_queue puis categorize_transactions · app : À faire, « Paiements notés ».',
    )
  })

  it('says which bank connection to renew (#1315)', () => {
    const todo = {
      kind: 'bank_consent',
      name: 'Banque fictive',
      endsOn: '2026-11-26',
    } as const
    expect(todoLine({ ...todo, ended: false })).toBe(
      'Connexion à la banque « Banque fictive » à renouveler avant le 26/11/2026. App : Relevés, « Renouveler ».',
    )
    expect(todoLine({ ...todo, ended: true })).toBe(
      'Connexion à la banque « Banque fictive » terminée : ses comptes ne sont plus lus. App : Relevés, « Renouveler ».',
    )
  })
})
