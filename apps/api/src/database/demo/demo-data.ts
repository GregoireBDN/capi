import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { BCRYPT_SALT_ROUNDS } from '#/auth/auth.constants'
import { categorize } from '#/categories/rules/categorize'
import {
  addDays,
  addMonths,
  parisMonth,
  parisToday,
  shiftMonth as shiftParisMonth,
} from '#/common/calendar'
import {
  CryptoCostBasisService,
  cryptoInvestedOn,
} from '#/crypto/cost-basis.service'
import { setOwner } from '#/database/owner-scope'
import {
  appSettingsTable,
  categoriesTable,
  contactsTable,
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { AccountsService } from '#/accounts/accounts.service'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { LinkedService, recurringShareHooks as shares } from '#/owed'
import { sharedClaimsTable } from '#/owed/linked/linked.schema'
import { OwedService } from '#/owed/owed.service'
import { PayslipsService } from '#/payslips/payslips.service'
import { revalue } from '#/positions/positions.repository'
import { RecurringService } from '#/recurring/recurring.service'
import { MONTHLY_TARGET_KEY } from '#/savings/savings.service'
import { SharedBudgetsService } from '#/shared-budgets/shared-budgets.service'
import { MEAL_VOUCHER_DAILY_CAP_CENTS } from '#/transactions/manual-transactions.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { linkMatchingTransfers } from '#/transactions/transfer-links/link-transfers'
import { seedBankFeeds } from './demo-bank'
import { createRandom, monthStart } from './demo-calendar'
import {
  DATA_LAG_DAYS,
  DEMO_FRIEND,
  DEMO_MONTHS,
  DEMO_NAME,
  PRNG_SEED,
} from './demo-constants'
import type {
  DemoContext,
  DemoDb,
  DemoOptions,
  DemoResult,
} from './demo-context'
import { seedCryptoMovements } from './demo-crypto'
import { seedCryptoValues } from './demo-crypto-values'
import { seedFuel } from './demo-fuel'
import { seedInvestments } from './demo-investments'
import { seedManualRows } from './demo-manual'
import { seedDinner, seedPaidBySam } from './demo-paid-by-contact'
import { seedBudgets, seedEnvelopes } from './demo-plans'
import { seedPayslips, seedRecurring } from './demo-recurring'
import {
  demoCategories,
  seedDemoAccounts,
  seedDemoRules,
  seedDemoUsers,
} from './demo-setup'
import { seedDemoUserSettings } from './demo-user-settings'

/**
 * Synthetic data for local manual testing (`pnpm db:demo`, #219): a verified
 * owner account and about 14 months of a fictional household's finances.
 * Every label, amount and name is made up; nothing comes from `data/`.
 *
 * The data goes through the app's own helpers so it behaves like imported
 * data: labels in the CIC format, merchants from `normalizeLabel`, categories
 * from the ordered rules (`categorize`), dedupe hashes from
 * `computeDedupeHashes`, running balances that pass the continuity check,
 * one committed `cic_csv` import per account and month (so `coverage/` sees
 * them), recurring items from `RecurringService.detect`.
 *
 * Deterministic: a seeded PRNG drives every choice, so the same `today`
 * gives the same data. Bank data stops `DATA_LAG_DAYS` before `today`
 * (Europe/Paris): the current month is partial and the previous one complete.
 */

export {
  CHECKING_OPENING_CENTS,
  DATA_LAG_DAYS,
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL,
  DEMO_FRIEND,
  DEMO_FRIEND_TERMS_VERSION,
  DEMO_INVITATION,
  DEMO_MONTHS,
  DEMO_NAME,
  DEMO_PASSWORD,
} from './demo-constants'
export type {
  DemoCounts,
  DemoDb,
  DemoOptions,
  DemoResult,
} from './demo-context'
export { seedDemoInvitation } from './demo-invitation'
export { hasExistingData, wipeAllData } from './demo-wipe'

/**
 * Creates the demo account and data. Expects a migrated database without
 * accounts or users (see `wipeAllData`); seeds the default categories first.
 * The services and helpers other domains own are passed in from here.
 */
export async function generateDemoData(
  db: DemoDb,
  options: DemoOptions = {},
): Promise<DemoResult> {
  const today = options.today ?? parisToday()
  const dataUntil = addDays(today, -DATA_LAG_DAYS)
  const firstMonth = addMonths(monthStart(dataUntil), -DEMO_MONTHS)
  const monthList: string[] = []
  for (let m = firstMonth; m <= dataUntil; m = addMonths(m, 1))
    monthList.push(m)
  const random = createRandom(options.user?.seed ?? PRNG_SEED)
  const rounds = options.bcryptRounds ?? BCRYPT_SALT_ROUNDS
  const ownerId = await seedDemoUsers(db, options, rounds)
  // Every row below is the demo owner's (ADR 0009).
  await setOwner(db, ownerId)
  await seedDemoUserSettings(db, ownerId)
  const ctx: DemoContext = {
    db,
    today,
    dataUntil,
    firstMonth,
    monthList,
    random,
    ...(await demoCategories(db)),
  }
  const accounts = await seedDemoAccounts(db, today)
  const rules = await seedDemoRules(ctx, accounts)
  const bank = await seedBankFeeds(ctx, accounts, { rules, categorize })
  // The two sides of the checking ↔ Livret A transfers, as an import links them.
  const linkedTransferPairs = await linkMatchingTransfers(db, bank.rowIds)
  const manual = await seedManualRows(
    ctx,
    accounts,
    MEAL_VOUCHER_DAILY_CAP_CENTS,
  )
  const investments = await seedInvestments(ctx, accounts, revalue)
  const costBasis = new CryptoCostBasisService({ db } as never)
  const crypto = await seedCryptoMovements(ctx, accounts, (outId, inId) =>
    costBasis.writeLink(db, outId, inId, 'auto'),
  )
  const cryptoValues = await seedCryptoValues(
    ctx,
    { accounts, run: crypto },
    { load: () => costBasis.load(db), investedOn: cryptoInvestedOn },
  )
  const budgets = await seedBudgets(ctx)
  // Savings target.
  await db
    .insert(appSettingsTable)
    .values({ key: MONTHLY_TARGET_KEY, value: 60_000 })
    .onConflictDoUpdate({
      target: [appSettingsTable.userId, appSettingsTable.key],
      set: { value: 60_000 },
    })
  const envelopeCount = await seedEnvelopes(
    ctx,
    accounts,
    new EnvelopesService({ db } as never, new AccountsService({ db } as never)),
  )
  await seedPayslips(
    ctx,
    new PayslipsService({ db } as never),
    demoPayslipLines,
  )
  const recurringService = () => new RecurringService({ db } as never, shares)
  await seedRecurring(ctx, recurringService)
  const owedCounts = await seedMoneyOwed(db, recurringService(), {
    rentCategoryId: ctx.category('rent').id,
    leisureCategoryId: ctx.category('leisure').id,
    benefitsCategoryId: ctx.category('benefits').id,
    dataUntil,
  })
  const [{ count: recurringItems }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(recurringItemsTable)
  return {
    dataUntil,
    counts: {
      accounts: accounts.count + 1,
      transactions: bank.transactions + manual,
      manualTransactions: manual,
      reviewQueue: bank.review,
      splits: bank.splits,
      linkedTransferPairs,
      imports: bank.imports,
      snapshots: investments.snapshots + cryptoValues,
      rules: rules.length,
      budgets,
      envelopes: envelopeCount,
      cryptoHoldings: crypto.holdings,
      positionStatements: investments.statements,
      dividends: investments.dividends,
      recurringItems,
      ...owedCounts,
    },
  }
}

/**
 * Money owed (#359), through the app's own service: the rent shared 50/50
 * with Camille for the last four months (her transfers linked, the latest
 * left for the review queue's suggestion), last month's dinner with Alex and
 * Sam (Alex paid, Sam's share let go), and a concert Sam paid for the owner
 * (his part still owed). Synthetic names only.
 */
async function seedMoneyOwed(
  db: DemoDb,
  recurring: RecurringService,
  ids: {
    rentCategoryId: string
    leisureCategoryId: string
    benefitsCategoryId: string
    dataUntil: string
  },
): Promise<{ contacts: number; receivables: number }> {
  const owed = new OwedService(
    { db } as never,
    new TransactionsService({ db } as never),
    recurring,
  )
  const byLabel = async (pattern: string) =>
    db
      .select({
        id: transactionsTable.id,
        bookingDate: transactionsTable.bookingDate,
        amountCents: transactionsTable.amountCents,
      })
      .from(transactionsTable)
      .where(sql`${transactionsTable.rawLabel} like ${`%${pattern}%`}`)
      .orderBy(asc(transactionsTable.bookingDate))

  const [rent] = await db
    .select({ id: recurringItemsTable.id })
    .from(recurringItemsTable)
    .where(
      and(
        eq(recurringItemsTable.categoryId, ids.rentCategoryId),
        eq(recurringItemsTable.status, 'confirmed'),
      ),
    )
  const camilleTransfers = await byLabel('CAMILLE MARTIN')
  if (rent && camilleTransfers.length > 0) {
    const share = await owed.setRecurringShare(rent.id, {
      contactName: 'Camille',
      bps: 5_000,
      from: monthStart(camilleTransfers[0].bookingDate),
    })
    await owed.updateContact(share.contactId, {
      matchLabels: ['CAMILLE MARTIN'],
      repaymentDay: 5,
    })
    for (const transfer of camilleTransfers.slice(0, -1)) {
      const options = await owed.repaymentOptions(transfer.id, share)
      if (options.suggestion.length === 0) continue
      await owed.linkRepayment({
        transactionId: transfer.id,
        items: options.suggestion,
      })
    }
  }

  // Her half of the housing benefit for the same months (#950): what the
  // owner owes her, offered as « Compenser » against the rent.
  const [benefit] = await db
    .select({ id: recurringItemsTable.id })
    .from(recurringItemsTable)
    .where(
      and(
        eq(recurringItemsTable.categoryId, ids.benefitsCategoryId),
        eq(recurringItemsTable.status, 'confirmed'),
      ),
    )
  if (benefit && camilleTransfers.length > 0) {
    await owed.setRecurringShare(benefit.id, {
      contactName: 'Camille',
      bps: 5_000,
      from: monthStart(camilleTransfers[0].bookingDate),
    })
  }

  await seedDinner(owed, byLabel)
  // « Quelqu’un a payé pour moi » (a concert, the gym every month), fuel.
  await seedPaidBySam(db, owed, ids)
  await seedFuel(db, ids.dataUntil)

  const [{ contacts }] = await db
    .select({ contacts: sql<number>`count(*)::int` })
    .from(contactsTable)
  const [{ receivables }] = await db
    .select({ receivables: sql<number>`count(*)::int` })
    .from(receivablesTable)
  return { contacts, receivables }
}

/**
 * Links the two demo users (#561): the owner's « Alex » is the friend's
 * account. Two dinners shared with Alex after linking reach the friend's
 * « Je dois »: the older one agreed, the latest still « Nouveau ».
 */
export async function seedDemoLink(
  db: DemoDb,
  ownerId: string,
  friendId: string,
): Promise<void> {
  const database = { db } as never
  const linked = new LinkedService(database)
  const owed = (): OwedService =>
    new OwedService(
      database,
      new TransactionsService(database),
      new RecurringService(database, shares),
      linked,
    )

  await setOwner(db, ownerId)
  const [alex] = await db
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(eq(contactsTable.name, 'Alex'))
  if (!alex) return
  await linked.ask(alex.id, { email: DEMO_FRIEND.email })

  await setOwner(db, friendId)
  const [request] = await linked.incoming()
  if (!request) return
  await linked.accept({ linkId: request.id, contactName: DEMO_NAME })

  await setOwner(db, ownerId)
  const [restaurants] = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, 'restaurants_cafes'))
  const dinners = restaurants
    ? await db
        .select({
          id: transactionsTable.id,
          amountCents: transactionsTable.amountCents,
        })
        .from(transactionsTable)
        .where(
          and(
            eq(transactionsTable.categoryId, restaurants.id),
            lt(transactionsTable.amountCents, -1_000),
            isNull(transactionsTable.paidByContactId),
          ),
        )
        .orderBy(desc(transactionsTable.bookingDate))
        .limit(2)
    : []
  for (const dinner of dinners) {
    await owed().createShares({
      transactionId: dinner.id,
      shares: [
        {
          contactId: alex.id,
          amountCents: Math.floor(-dinner.amountCents / 2),
        },
      ],
    })
  }

  // A title of the owner's own on the latest (« Ce que Alex lit »).
  const [latest] = await db
    .select({ fromReceivableId: sharedClaimsTable.fromReceivableId })
    .from(sharedClaimsTable)
    .orderBy(desc(sharedClaimsTable.bookedOn))
    .limit(1)
  if (latest?.fromReceivableId) {
    await linked.setTitle(latest.fromReceivableId, 'Dîner du vendredi')
  }

  await setOwner(db, friendId)
  await owed().summary()
  const [older] = await db
    .select({ toReceivableId: sharedClaimsTable.toReceivableId })
    .from(sharedClaimsTable)
    .orderBy(asc(sharedClaimsTable.bookedOn))
    .limit(1)
  if (older?.toReceivableId) await linked.agree(older.toReceivableId)

  // The other way (#705): the friend notes « Compte démo a payé pour moi »
  // on one of the owner's recent restaurant bills, half of it, which Capi guesses
  // on the owner's side (« Nouveau » in « On me doit »).
  await setOwner(db, ownerId)
  const [outing] = await db
    .select({
      bookingDate: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
    })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.categoryId, restaurants?.id ?? sql`null`),
        lt(transactionsTable.amountCents, -2_000),
        isNull(transactionsTable.paidByContactId),
        sql`not exists (select 1 from ${receivablesTable} r where r.transaction_id = ${transactionsTable.id})`,
        sql`not exists (select 1 from ${transactionSplitsTable} s where s.transaction_id = ${transactionsTable.id})`,
      ),
    )
    .orderBy(desc(transactionsTable.bookingDate))
    .limit(1)
  await setOwner(db, friendId)
  const [owner] = await db
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(eq(contactsTable.name, DEMO_NAME))
  const [category] = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, 'restaurants_cafes'))
  if (outing && owner && category) {
    await owed().createDebt({
      contactId: owner.id,
      billCents: -outing.amountCents,
      partCents: Math.floor(-outing.amountCents / 2),
      categoryId: category.id,
      bookingDate: outing.bookingDate,
      label: 'Sortie',
    })
  }
  await setOwner(db, ownerId)
}

/**
 * A budget the two demo users share (#562): the owner starts it with
 * « Alex » (the friend's account), the friend joins; three lines, each
 * filled by both sides' own categories, the owner showing the detail of his
 * outings. Both write their last three months.
 */
export async function seedDemoSharedBudget(
  db: DemoDb,
  ownerId: string,
  friendId: string,
): Promise<void> {
  const shared = new SharedBudgetsService({ db } as never)
  const current = parisMonth()
  const from = shiftParisMonth(current, -2)
  const months = [from, shiftParisMonth(current, -1), current]
  const lines = [
    {
      name: 'Courses',
      icon: 'shopping-cart',
      color: '#1baf7a',
      targetCents: 140_000,
      slugs: ['groceries'],
    },
    {
      name: 'Sorties',
      icon: 'beer',
      color: '#e87ba4',
      targetCents: 70_000,
      slugs: ['restaurants_cafes', 'leisure'],
    },
    {
      name: 'Maison',
      icon: 'house',
      color: '#eda100',
      targetCents: 25_000,
      slugs: ['energy'],
    },
  ] as const

  await setOwner(db, ownerId)
  const [alex] = await db
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(eq(contactsTable.name, 'Alex'))
  if (!alex) return
  const created = await shared.create(alex.id)
  await setOwner(db, friendId)
  await shared.join(created.id)
  for (const line of lines) {
    await shared.createLine({
      budgetId: created.id,
      name: line.name,
      icon: line.icon,
      color: line.color,
      targetCents: line.targetCents,
      month: from,
    })
  }
  const lineIds = (await shared.month(created.id, current)).lines.map(
    (l) => l.id,
  )
  for (const userId of [ownerId, friendId]) {
    await setOwner(db, userId)
    for (const [index, line] of lines.entries()) {
      const categories = await db
        .select({ id: categoriesTable.id })
        .from(categoriesTable)
        .where(inArray(categoriesTable.slug, [...line.slugs]))
      await shared.mapLine({
        lineId: lineIds[index],
        categoryIds: categories.map((c) => c.id),
        // The owner shows his outings; the friend keeps theirs to himself.
        shareDetail: userId === ownerId && line.name === 'Sorties',
      })
    }
    for (const month of months) await shared.month(created.id, month)
  }
  await setOwner(db, ownerId)
}

/**
 * A demo payslip's lines (#842): the gross of 3 900 € (plus `overtime`),
 * contributions, mutuelle, meal vouchers, down to 3 170 € before tax.
 */
function demoPayslipLines(overtime: number) {
  type Line = {
    group:
      | 'pay'
      | 'health'
      | 'mutual'
      | 'retirement'
      | 'family'
      | 'unemployment'
      | 'csg'
      | 'relief'
      | 'meal_vouchers'
    label: string
    baseCents: number | null
    employeeRate: string | null
    employeeCents: number | null
    employerRate: string | null
    employerCents: number | null
  }
  const line = (
    group: Line['group'],
    label: string,
    employeeCents: number | null,
    employerCents: number | null,
    baseCents: number | null = 390_000,
    employeeRate: string | null = null,
    employerRate: string | null = null,
  ): Line => ({
    group,
    label,
    baseCents,
    employeeRate,
    employeeCents,
    employerRate,
    employerCents,
  })
  return [
    line('pay', 'Salaire de base', 390_000, null, null),
    ...(overtime
      ? [line('pay', 'Heures supplémentaires', overtime, null, null)]
      : []),
    line('health', 'Sécurité Sociale - Maladie', null, 50_700, 390_000),
    line('mutual', 'Complémentaire - Santé', -3_500, 3_500, null),
    line('retirement', 'Sécurité Sociale plafonnée', -21_000, 33_000, 390_000),
    line('retirement', 'Complémentaire Tranche 1', -9_000, 21_000, 390_000),
    line('family', 'Famille', null, 13_650, 390_000),
    line('unemployment', 'Chômage', null, 16_475, 390_000),
    line('unemployment', 'APEC', -100, 100, 390_000),
    line('csg', 'CSG déductible', -22_000, null, 395_000),
    line('csg', 'CSG/CRDS non déductible', -8_400, null, 395_000),
    line(
      'relief',
      'Exonérations de cotisations employeur',
      null,
      -12_000,
      null,
    ),
    line(
      'meal_vouchers',
      'Titres-restaurant',
      -9_000,
      9_000,
      2_000,
      '4.5000',
      '4.5000',
    ),
  ]
}
