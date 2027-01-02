import { addDays } from '#/common/calendar'
import { accountsTable, balanceSnapshotsTable } from '#/database/schema'
import { lastDayOf } from './demo-calendar'
import type { DemoAccounts, DemoContext } from './demo-context'
import {
  CTO_SECURITIES,
  CTO_STATEMENT_MONTHS,
  DEMO_SECURITIES,
  PEA_STATEMENT_MONTHS,
  type Revalue,
  seedAnnouncedDividends,
  seedDividends,
  seedPositions,
} from './demo-positions'

/**
 * Investment values: one snapshot per month end with contributions (the
 * life insurance's last two estimated, #939), a « Solde seul » savings
 * account, the PEA's and compte-titres' lines.
 */

interface Investment {
  account: { id: string }
  value: number
  contributions: number
  monthly: number
  drift: readonly [number, number]
  /**
   * Fed by the linked « VIR SEPA VERS PEA » transfers (#296): the
   * contributions are typed once, on a statement before the first one.
   */
  linked?: boolean
  /**
   * Its last month ends have no statement (#939): the API's daily job
   * estimates them from the values before (the dice are drawn all the same).
   */
  unstatedMonths?: number
}

interface InvestmentCounts {
  snapshots: number
  statements: number
  dividends: number
}

/** Every investment row; the dice in the order the demo always drew them. */
export async function seedInvestments(
  ctx: DemoContext,
  accounts: DemoAccounts,
  revalue: Revalue,
): Promise<InvestmentCounts> {
  const { db, today, random } = ctx
  // The PEA's last months come from its lines (#413, ADR 0006): monthly
  // statements of three synthetic ETFs, its values computed from them.
  const statementDays = ctx.monthList
    .map(lastDayOf)
    .filter((day) => day <= ctx.dataUntil)
    .slice(-PEA_STATEMENT_MONTHS)
  const monthly = await seedMonthlyValues(ctx, accounts, statementDays)
  let snapshots = monthly.count + (await seedTypedAccounts(ctx))
  const peaLines = await seedPositions(
    db,
    {
      accountId: accounts.pea.id,
      securities: DEMO_SECURITIES,
      days: statementDays,
      startValueCents: monthly.peaValueAtFirstStatement,
      monthlyCents: 20_000,
      today,
      random,
    },
    revalue,
  )
  // The compte-titres (#414): its lines over the last months, no invested
  // amount typed (its lines' cost stands in), and the dividends it received.
  const ctoDays = statementDays.slice(-CTO_STATEMENT_MONTHS)
  const ctoLines = await seedPositions(
    db,
    {
      accountId: accounts.securitiesAccount.id,
      securities: CTO_SECURITIES,
      days: ctoDays,
      startValueCents: 640_000,
      monthlyCents: 0,
      today,
      random,
    },
    revalue,
  )
  snapshots += peaLines.values + ctoLines.values
  const dividends = await seedDividends(
    db,
    accounts.securitiesAccount.id,
    ctoDays,
  )
  await seedAnnouncedDividends(db, ctoDays)
  return {
    snapshots,
    statements: peaLines.statements + ctoLines.statements,
    dividends,
  }
}

/** One snapshot per month end, contributions alongside. */
async function seedMonthlyValues(
  ctx: DemoContext,
  accounts: DemoAccounts,
  statementDays: string[],
): Promise<{ count: number; peaValueAtFirstStatement: number }> {
  const investments: Investment[] = [
    {
      account: accounts.pea,
      value: 1_200_000,
      contributions: 1_100_000,
      monthly: 20_000,
      drift: [-0.03, 0.04],
      linked: true,
    },
    {
      account: accounts.lifeInsurance,
      value: 800_000,
      contributions: 750_000,
      monthly: 0,
      drift: [0.001, 0.003],
      unstatedMonths: 2,
    },
    {
      account: accounts.employeeSavings,
      value: 350_000,
      contributions: 320_000,
      monthly: 10_000,
      drift: [-0.02, 0.03],
    },
  ]
  let count = 0
  let peaValueAtFirstStatement = 0
  for (const investment of investments) {
    const run = investmentSnapshots(ctx, {
      investment,
      statementDays,
      peaId: accounts.pea.id,
    })
    if (run.peaValue !== null) peaValueAtFirstStatement = run.peaValue
    await ctx.db.insert(balanceSnapshotsTable).values(run.snapshots)
    count += run.snapshots.length
  }
  return { count, peaValueAtFirstStatement }
}

/**
 * An investment's month ends; the PEA's from its first statement on come
 * from its lines (`peaValue`: its value that day).
 */
function investmentSnapshots(
  ctx: DemoContext,
  {
    investment,
    statementDays,
    peaId,
  }: { investment: Investment; statementDays: string[]; peaId: string },
) {
  let value = investment.value
  let contributions = investment.contributions
  const linked = investment.linked ?? false
  let peaValue: number | null = null
  const snapshots: (typeof balanceSnapshotsTable.$inferInsert)[] = []
  if (linked) {
    snapshots.push({
      accountId: investment.account.id,
      date: addDays(ctx.monthList[0], -1),
      valueCents: value,
      contributionsCents: contributions,
    })
  }
  const lastStated = ctx.monthList
    .map(lastDayOf)
    .filter((day) => day <= ctx.dataUntil)
    .at(-1 - (investment.unstatedMonths ?? 0))
  for (const month of ctx.monthList) {
    const date = lastDayOf(month)
    if (date > ctx.dataUntil) break
    const [low, high] = investment.drift
    value =
      Math.round(value * (1 + low + (high - low) * ctx.random.next())) +
      investment.monthly
    contributions += investment.monthly
    if (investment.account.id === peaId && date >= statementDays[0]) {
      if (date === statementDays[0]) peaValue = value
      continue
    }
    if (lastStated === undefined || date > lastStated) continue
    snapshots.push({
      accountId: investment.account.id,
      date,
      valueCents: value,
      contributionsCents: linked ? null : contributions,
    })
  }
  return { snapshots, peaValue }
}

/**
 * The « Solde seul » accounts (#775): no import, a balance typed at each month
 * end but the last, so « À faire » asks for « Mes soldes », one account after
 * the other (#1635). Returns how many balances.
 */
async function seedTypedAccounts(ctx: DemoContext): Promise<number> {
  const typedDays = ctx.monthList
    .map(lastDayOf)
    .filter((day) => day <= ctx.dataUntil)
    .slice(-7, -1)
  let typedBalance = 2_400_00
  const accounts = [
    {
      name: 'LDDS',
      type: 'savings' as const,
      balances: typedDays.map(() => {
        typedBalance += 30_00 + Math.round(ctx.random.next() * 40_00)
        return typedBalance
      }),
    },
    {
      name: 'Livret jeune',
      type: 'savings' as const,
      balances: typedDays.map((_day, month) => 1_390_00 + month * 30_00),
    },
    {
      name: 'Compte joint',
      type: 'checking' as const,
      balances: typedDays.map((_day, month) => 612_40 - (month % 3) * 85_15),
    },
  ]
  const added = await ctx.db
    .insert(accountsTable)
    .values(
      accounts.map(({ name, type }, index) => ({
        name,
        type,
        institution: 'Banque Démo',
        position: 9 + index,
        balanceOnly: true,
      })),
    )
    .returning()
  const typedSnapshots = accounts.flatMap(({ name, balances }) => {
    const accountId = added.find((account) => account.name === name)!.id
    return typedDays.map((date, month) => ({
      accountId,
      date,
      valueCents: balances[month],
    }))
  })
  if (typedSnapshots.length > 0) {
    await ctx.db.insert(balanceSnapshotsTable).values(typedSnapshots)
  }
  return typedSnapshots.length
}
