import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import type { accountsTable, SelectCategory } from '#/database/schema'
import type { Random } from './demo-calendar'

/**
 * What every part of the demo generator shares: the database, the days it
 * covers, its dice, the categories and the demo accounts.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** A Drizzle database or transaction. */
export type DemoDb = Db | Tx

export interface DemoOptions {
  /** `YYYY-MM-DD` in Europe/Paris; defaults to now. */
  today?: string
  /** bcrypt cost of the password hash (lower in specs). */
  bcryptRounds?: number
  /** Another demo user than the main one (`DEMO_FRIEND`), same password. */
  user?: {
    email: string
    name: string
    seed: number
    /**
     * The example account (#1538, `EXAMPLE_USER`): no password, the role
     * `example`, and nothing of a tester (usage, remarks, taught words).
     */
    example?: boolean
  }
}

interface DemoCounts {
  accounts: number
  transactions: number
  manualTransactions: number
  reviewQueue: number
  splits: number
  /** Transfers between two cash accounts linked on both sides (#296). */
  linkedTransferPairs: number
  imports: number
  snapshots: number
  rules: number
  budgets: number
  envelopes: number
  cryptoHoldings: number
  /** A PEA's position statements (#413). */
  positionStatements: number
  /** A compte-titres' dividends (#414). */
  dividends: number
  recurringItems: number
  /** Money owed (#359). */
  contacts: number
  receivables: number
}

export interface DemoResult {
  dataUntil: string
  counts: DemoCounts
}

export interface DemoContext {
  db: DemoDb
  today: string
  /** The last bank row's day. */
  dataUntil: string
  firstMonth: string
  /** First day of each month, oldest first. */
  monthList: string[]
  random: Random
  /** A default category by slug; throws when missing. */
  category: (slug: string) => SelectCategory
  categoriesById: Map<string, SelectCategory>
}

type Account = typeof accountsTable.$inferSelect

export interface DemoAccounts {
  checking: Account
  livret: Account
  pea: Account
  lifeInsurance: Account
  employeeSavings: Account
  crypto: Account
  mealVoucher: Account
  exchange: Account
  securitiesAccount: Account
  /** How many were created. */
  count: number
}
