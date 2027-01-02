import * as bcrypt from 'bcryptjs'
import {
  accountsTable,
  categorizationRulesTable,
  savingsRatesTable,
  type SelectCategorizationRule,
  type SelectCategory,
  usersTable,
} from '#/database/schema'
import { acceptedTerms } from '#/user/user.schema'
import { RULES } from './demo-catalogue'
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL,
  DEMO_FRIEND_TERMS_VERSION,
  DEMO_NAME,
  DEMO_PASSWORD,
} from './demo-constants'
import type {
  DemoAccounts,
  DemoContext,
  DemoDb,
  DemoOptions,
} from './demo-context'
import { withFuelCategory } from './demo-fuel'

/** The demo's first rows: its users, categories, accounts and rules. */

/**
 * The owner account, verified, password set directly (sign-up rules don't
 * apply), and for the main demo user its separate admin account (#704): a
 * preview can try invitations. Returns the owner's id.
 */
export async function seedDemoUsers(
  db: DemoDb,
  options: DemoOptions,
  rounds: number,
): Promise<string> {
  const example = options.user?.example === true
  // The example account has no password: nobody signs in to it (#1538).
  const passwordHash = example ? null : await bcrypt.hash(DEMO_PASSWORD, rounds)
  const [owner] = await db
    .insert(usersTable)
    .values({
      email: options.user?.email ?? DEMO_EMAIL,
      name: options.user?.name ?? DEMO_NAME,
      passwordHash,
      ...(example ? { role: 'example' as const } : {}),
      emailVerifiedAt: new Date(),
      ...(options.user && !example
        ? {
            termsAcceptedAt: new Date(),
            termsVersion: DEMO_FRIEND_TERMS_VERSION,
          }
        : acceptedTerms()),
    })
    .returning({ id: usersTable.id })
  if (!options.user) {
    await db.insert(usersTable).values({
      email: DEMO_ADMIN_EMAIL,
      name: DEMO_NAME,
      passwordHash,
      emailVerifiedAt: new Date(),
      role: 'admin',
      ...acceptedTerms(),
    })
  }
  return owner.id
}

/** The owner's categories (fuel included), by slug and by id. */
export async function demoCategories(
  db: DemoDb,
): Promise<Pick<DemoContext, 'category' | 'categoriesById'>> {
  const categories = await withFuelCategory(db)
  const bySlug = new Map(categories.map((c) => [c.slug, c]))
  const categoriesById = new Map<string, SelectCategory>(
    categories.map((c) => [c.id, c]),
  )
  const category = (slug: string): SelectCategory => {
    const found = bySlug.get(slug)
    if (!found) throw new Error(`Missing default category ${slug}`)
    return found
  }
  return { category, categoriesById }
}

/** The demo accounts, in the order `seedDemoAccounts` names them. */
function accountSpecs(today: string): (typeof accountsTable.$inferInsert)[] {
  return [
    {
      name: 'Compte courant',
      type: 'checking',
      institution: 'CIC',
      position: 0,
    },
    { name: 'Livret A', type: 'savings', institution: 'CIC', position: 1 },
    {
      name: 'PEA',
      type: 'brokerage',
      institution: 'Courtier Démo',
      position: 2,
      // Its 5 years fall within the next year or so (#413).
      openedOn: `${Number(today.slice(0, 4)) - 4}-03-12`,
    },
    {
      name: 'Assurance vie',
      type: 'life_insurance',
      institution: 'Assureur Démo',
      position: 4,
    },
    {
      name: 'PEE Acme',
      type: 'employee_savings',
      institution: 'Épargne Démo',
      position: 5,
    },
    {
      name: 'Ledger',
      type: 'crypto',
      cryptoSource: 'manual',
      position: 6,
    },
    {
      name: 'Titres-restaurant',
      type: 'meal_voucher',
      institution: 'Carte Démo',
      position: 7,
    },
    {
      name: 'Binance',
      type: 'crypto',
      cryptoSource: 'exchange',
      cryptoProvider: 'binance',
      position: 8,
    },
    // A compte-titres (#414): lines like the PEA's, dividends typed.
    {
      name: 'Compte-titres',
      type: 'securities',
      institution: 'Courtier Démo',
      position: 3,
    },
  ]
}

/** The demo accounts, one of each type (the « Solde seul » one comes later). */
export async function seedDemoAccounts(
  db: DemoDb,
  today: string,
): Promise<DemoAccounts> {
  const accountRows = await db
    .insert(accountsTable)
    .values(accountSpecs(today))
    .returning()
  const [
    checking,
    livret,
    pea,
    lifeInsurance,
    employeeSavings,
    crypto,
    mealVoucher,
    exchange,
    securitiesAccount,
  ] = accountRows
  // Its interest this year and the last (#2001); the other savings accounts
  // have no rate yet.
  await db.insert(savingsRatesTable).values({
    accountId: livret.id,
    effectiveFrom: `${Number(today.slice(0, 4)) - 1}-01-01`,
    bps: 170,
  })
  return {
    checking,
    livret,
    pea,
    lifeInsurance,
    employeeSavings,
    crypto,
    mealVoucher,
    exchange,
    securitiesAccount,
    count: accountRows.length,
  }
}

/** Rules, in creation order (evaluated most specific first, #299). */
export async function seedDemoRules(
  ctx: DemoContext,
  accounts: DemoAccounts,
): Promise<SelectCategorizationRule[]> {
  const { db, category } = ctx
  const { pea, exchange } = accounts
  return db
    .insert(categorizationRulesTable)
    .values(
      RULES.map((rule, i) => ({
        position: i,
        matchType: 'contains' as const,
        labelPattern: rule.pattern,
        categoryId: category(rule.slug).id,
        merchant: rule.merchant ?? null,
        counterpartAccountId:
          rule.counterpart === 'pea'
            ? pea.id
            : rule.counterpart === 'exchange'
              ? exchange.id
              : null,
      })),
    )
    .returning()
}
