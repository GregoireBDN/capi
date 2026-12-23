/** The fields of the API's DTOs the trial reads. */

export type AccountType =
  | 'checking'
  | 'savings'
  | 'brokerage'
  | 'securities'
  | 'life_insurance'
  | 'employee_savings'
  | 'crypto'
  | 'meal_voucher'
  | 'gift_card'

export interface Category {
  id: string
  name: string
  slug: string
  kind: 'expense' | 'income' | 'transfer'
  color: string | null
  icon: string | null
  archivedAt: string | null
}

export interface Account {
  id: string
  name: string
  type: AccountType
  balanceCents: number | null
  archivedAt: string | null
}

export interface Suggestions {
  items: { label: string; categoryId: string | null }[]
  categoryIds: string[]
}

export interface BudgetLine {
  categoryId: string
  name: string
  color: string | null
  icon: string | null
  targetCents: number
  remainingCents: number
  aheadOfPace: boolean
}

export interface Budgets {
  today: string
  items: BudgetLine[]
}

export interface Widget {
  type: string
  hidden: boolean
  accountIds: string[] | null
  categoryIds: string[] | null
}

export interface Overview {
  netWorth: { totalCents: number }
  accounts: {
    id: string
    name: string
    type: AccountType
    balanceCents: number | null
  }[]
  current: { incomeCents: number; expenseCents: number; netCents: number }
  period: { status: 'complete' | 'partial' | 'empty' }
}

export interface History {
  months: {
    month: string
    netWorthCents: number | null
    accounts: { accountId: string; balanceCents: number }[]
  }[]
}

export interface SecondFactor {
  token: string
  passkey: boolean
  totp: boolean
}

export interface LoginResult {
  success?: boolean
  secondFactor?: SecondFactor
}

export interface NewExpense {
  amountCents: number
  kind: 'expense'
  direction: 'out'
  categoryId: string
  bookingDate: string
  label: string | null
  accountId: string
  isOneOff: boolean
  note: string | null
  key: string
}

export interface Transaction {
  id: string
  amountCents: number
  category: { name: string } | null
}
