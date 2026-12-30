import type { KnownNames, NamedCategory } from '../reading/details'

/** The exam's day: a Tuesday, two days before the year ends. */
export const EXAM_DAY = '2026-12-29'

const named = (name: string) => ({ id: name, name })

const CATEGORIES: Readonly<Record<string, string>> = {
  rent: 'Loyer',
  energy: 'Énergie',
  groceries: 'Courses',
  restaurants_cafes: 'Restaurants & cafés',
  transport: 'Transport',
  fuel: 'Carburant',
  subscriptions: 'Abonnements',
  insurance: 'Assurances',
  telecom: 'Télécom',
  health: 'Santé',
  shopping: 'Shopping',
  leisure: 'Loisirs',
  travel: 'Voyages',
  bank_fees: 'Frais bancaires',
  cash_withdrawal: 'Retraits d’espèces',
  taxes: 'Impôts',
  gifts: 'Cadeaux',
  shared_expenses: 'Dépenses partagées',
  other_expense: 'Autres dépenses',
  salary: 'Salaire',
  family_support: 'Aide familiale',
  meal_vouchers: 'Titres-restaurant',
  benefits: 'Aides & allocations',
  refunds: 'Remboursements',
  other_income: 'Autres revenus',
  internal_transfer: 'Virement interne',
}

const INCOMES: ReadonlySet<string> = new Set([
  'salary',
  'family_support',
  'meal_vouchers',
  'benefits',
  'refunds',
  'other_income',
])

const kindOf = (slug: string) => {
  if (slug === 'internal_transfer') return 'transfer'
  return INCOMES.has(slug) ? 'income' : 'expense'
}

/** Who the exam asks for: made up, one of each thing Capi keeps. */
export const EXAM_NAMES: KnownNames = {
  categories: Object.entries(CATEGORIES).map(
    ([slug, name]): NamedCategory => ({
      id: slug,
      slug,
      name,
      kind: kindOf(slug),
    }),
  ),
  accounts: [
    { ...named('Compte courant'), type: 'checking', institution: 'CIC' },
    { ...named('Livret A'), type: 'savings', institution: 'CIC' },
    { ...named('LDDS'), type: 'savings', institution: 'CIC' },
    { ...named('Titres-restaurant'), type: 'meal_voucher' },
    { ...named('Carte cadeau Noël'), type: 'gift_card' },
    { ...named('PEA'), type: 'brokerage' },
    { ...named('Compte-titres'), type: 'securities' },
    { ...named('Assurance vie'), type: 'life_insurance' },
    { ...named('PEE Acme'), type: 'employee_savings' },
    { ...named('Binance'), type: 'crypto' },
    { ...named('Ledger'), type: 'crypto' },
  ],
  people: ['Léa', 'Camille Martin', 'Hugo'].map(named),
  envelopes: ['Vacances en Italie', 'Imprévus', 'Apport immobilier'].map(named),
  cars: ['Scénic', 'Clio de Léa'].map(named),
  shops: [
    'Carrefour',
    'Lidl',
    'Monoprix',
    'Amazon',
    'Uber Eats',
    'Uber',
    'SNCF Connect',
    'TotalEnergies',
    'Boulangerie Paul',
    'Darty',
    'Decathlon',
    'Pharmacie du Centre',
    'Zara',
    'Foncia',
    'Netflix',
    'Spotify',
    'Free Mobile',
    'Basic-Fit',
    'EDF',
    'MAIF',
  ],
  subscriptions: [
    'Netflix',
    'Spotify',
    'Free Mobile',
    'Basic-Fit',
    'EDF',
    'MAIF',
    'Foncia',
  ],
  own: [
    { said: 'muscu', kind: 'shop', thing: 'Basic-Fit' },
    { said: 'bagnole', kind: 'category', thing: 'fuel' },
    { said: 'mamie', kind: 'person', thing: 'Léa' },
    { said: 'baraque', kind: 'account', thing: 'Compte courant' },
    { said: 'bas de laine', kind: 'envelope', thing: 'Imprévus' },
  ],
}
