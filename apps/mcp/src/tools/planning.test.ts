// « Réserves » in savings_and_goals and « L'année qui vient » in
// subscriptions (#1571): the API's figures as they are, and nothing of a
// module that is off. Synthetic data only.
import { describe, expect, it } from 'vitest'
import type {
  RecurringSummaryDto,
  ReserveDto,
  ReservesDto,
  SavingsOverviewDto,
  YearAheadDto,
} from '../api/types.js'
import {
  flow,
  livret,
  NO_YEAR_AHEAD,
  period,
  streamflix,
} from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'

const overview = {
  currentMonth: '2026-11',
  period: period(),
  current: flow({ month: '2026-11' }),
  previous: flow(),
  moved: { toSavingsCents: 0, toInvestmentsCents: 0, totalCents: 0 },
  monthlyTargetCents: null,
  months: [],
  averages: [],
  stock: {
    totalCents: 0,
    gainCents: null,
    cash: { totalCents: 0, accounts: [] },
    investments: {
      totals: {
        valueCents: 0,
        contributionsCents: null,
        gainCents: null,
        returnRate: null,
      },
      accounts: [],
    },
  },
} as unknown as SavingsOverviewDto

function reserve(overrides: Partial<ReserveDto>): ReserveDto {
  return {
    envelopeId: 'e1',
    name: 'Matelas',
    icon: null,
    color: null,
    rank: 1,
    totalCents: 120000,
    monthlyCents: null,
    shareIsOwn: false,
    plannedCents: 25000,
    targetCents: 300000,
    dueDate: null,
    remainingCents: 180000,
    monthsToFull: 8,
    fullMonth: '2027-07',
    late: false,
    ...overrides,
  }
}

const plan = {
  currentMonth: '2026-11',
  monthlyCents: 40000,
  monthlyIsTarget: true,
  monthlySource: 'target',
  averageExpenseCents: 150000,
  allocatedCents: 15000,
  cushionEnvelopeId: 'e1',
  reserves: [
    reserve({}),
    reserve({
      envelopeId: 'e2',
      name: 'Lisbonne',
      rank: 2,
      totalCents: 40000,
      monthlyCents: 15000,
      shareIsOwn: true,
      plannedCents: 15000,
      targetCents: 80000,
      dueDate: '2027-01-31',
      remainingCents: 40000,
      monthsToFull: 3,
      fullMonth: '2027-02',
      late: true,
    }),
    reserve({
      envelopeId: 'e3',
      name: 'Un jour',
      rank: 3,
      totalCents: 5000,
      plannedCents: 0,
      targetCents: null,
      remainingCents: null,
      monthsToFull: null,
      fullMonth: null,
    }),
  ],
} as unknown as ReservesDto

describe('savings_and_goals › Réserves (#1571)', () => {
  const routes = {
    '/api/savings/overview': overview,
    '/api/accounts': [livret],
    '/api/envelopes': [],
    '/api/envelopes/offers': { savings: [], transfers: [], expenses: [] },
  }

  it('lists the reserves in the plan’s order with the API’s figures', async () => {
    const { call } = await connect({ ...routes, '/api/reserves': plan })
    const { text, isError } = await call('savings_and_goals')
    expect(isError).toBe(false)
    expect(text).toContain(
      'Montant par mois : 400,00 € (la cible fixée par le propriétaire), dont 150,00 € en parts propres',
    )
    expect(text).toContain(
      '1. Matelas (matelas de sécurité) : 1 200,00 € sur 3 000,00 € · sans part à elle · reçoit 250,00 € le mois prochain · pleine en juillet 2027 (dans 8 mois) · il manque 1 800,00 €',
    )
    expect(text).toContain(
      '2. Lisbonne : 400,00 € sur 800,00 € · part 150,00 € / mois (fixée par le propriétaire) · reçoit 150,00 € le mois prochain · pleine en février 2027 (dans 3 mois) · il manque 400,00 € · échéance 31/01/2027 : en retard à ce rythme',
    )
    expect(text).toContain(
      '3. Un jour : 50,00 € · sans part à elle · reçoit 0,00 € le mois prochain · sans montant visé',
    )
    expect(text).toContain(
      'Matelas de sécurité : Matelas, 1 200,00 € ; un mois de dépenses vaut 1 500,00 € en moyenne.',
    )
    // The order is the plan's: rank 1 before rank 2 before rank 3.
    expect(text.indexOf('1. Matelas')).toBeLessThan(text.indexOf('2. Lisbonne'))
    expect(text.indexOf('2. Lisbonne')).toBeLessThan(text.indexOf('3. Un jour'))
  })

  it('says when the plan has no monthly amount or cushion', async () => {
    const { call } = await connect({
      ...routes,
      '/api/reserves': {
        ...plan,
        monthlyCents: null,
        monthlySource: null,
        cushionEnvelopeId: null,
      },
    })
    const { text } = await call('savings_and_goals')
    expect(text).toContain('Montant par mois : aucun')
    expect(text).toContain('Matelas de sécurité : aucun choisi.')
  })

  it('leaves the plan out while Enveloppes is off', async () => {
    const { call } = await connect({
      ...routes,
      '/api/envelopes': jsonError(404),
      '/api/envelopes/offers': jsonError(404),
      '/api/reserves': plan,
    })
    const { text, isError } = await call('savings_and_goals')
    expect(isError).toBe(false)
    expect(text).not.toContain('Réserves')
    expect(text).not.toContain('Enveloppes')
  })
})

describe('subscriptions › L’année qui vient (#1571)', () => {
  const total = { monthlyCents: 0, yearlyCents: 0, count: 0 }
  const summary: RecurringSummaryDto = {
    debits: { ...total, fixed: total, variable: total, subscriptions: total },
    credits: total,
    suggestedCount: 0,
    inactiveCount: 0,
    endedCount: 0,
  }
  const routes = {
    '/api/recurring/summary': summary,
    '/api/recurring': [streamflix],
    '/api/recurring/unfollowed': [],
  }
  const charge = (name: string, date: string, amountCents: number) => ({
    itemId: name,
    name,
    date,
    amountCents,
    termMonths: 12,
    accountName: 'Compte courant',
  })
  const year: YearAheadDto = {
    ...NO_YEAR_AHEAD,
    months: NO_YEAR_AHEAD.months.map((m) =>
      m.month === '2027-03'
        ? {
            month: m.month,
            totalCents: 20400,
            charges: [
              charge('Assurance Test', '2027-03-10', 12000),
              charge('Eau [fictive]', '2027-03-27', 8400),
            ],
          }
        : m,
    ),
    totalCents: 20400,
    restOfMonthCents: 8400,
  }

  it('lists the renewals per month and the year’s total, as the API gives them', async () => {
    const { call, calls } = await connect({
      ...routes,
      '/api/recurring/year-ahead': year,
    })
    const { text, isError } = await call('subscriptions')
    expect(isError).toBe(false)
    expect(text).toContain(
      "L'année qui vient (janvier 2027 à décembre 2027), renouvellements des prépayés (trimestriels, annuels), ma part : 204,00 € en tout.",
    )
    // Names are third-party text: quoted, brackets defused.
    expect(text).toContain(
      '- mars 2027 : 204,00 € · 10/03/2027 « Assurance Test » 120,00 € (pour 12 mois, Compte courant) ; 27/03/2027 « Eau (fictive) » 84,00 € (pour 12 mois, Compte courant)',
    )
    expect(text).not.toContain('- avril 2027')
    expect(text).toContain(
      'Encore à renouveler ce mois-ci, hors de ce total : 84,00 €.',
    )
    expect(
      calls.some((c) => c.url.pathname === '/api/recurring/year-ahead'),
    ).toBe(true)
  })

  it('says so when no prepaid debit renews', async () => {
    const { call } = await connect({
      ...routes,
      '/api/recurring/year-ahead': NO_YEAR_AHEAD,
    })
    const { text } = await call('subscriptions')
    expect(text).toContain(
      "L'année qui vient (janvier 2027 à décembre 2027) : aucun renouvellement de prépayé.",
    )
  })

  it('answers « module coupé » while Abonnements is off', async () => {
    const { call } = await connect({
      'GET /api/recurring': jsonError(404),
      'GET /api/recurring/summary': jsonError(404),
      'GET /api/recurring/unfollowed': jsonError(404),
      'GET /api/recurring/year-ahead': jsonError(404),
      'GET /api/modules': { modules: [], mcpToolsOff: ['subscriptions'] },
    })
    const { text, isError } = await call('subscriptions')
    expect(isError).toBe(true)
    expect(text).toContain('Réglages › Modules')
  })
})
