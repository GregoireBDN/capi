import { z } from 'zod'
import type {
  AccountEnvelopesDto,
  DashboardAccountDto,
  DashboardControllerHistoryData,
  DashboardHistoryDto,
  DashboardOverviewDto,
  EnvelopeSummaryDto,
  HistoryMonthDto,
} from '../api/types.js'
import {
  euros,
  eurosOrUnknown,
  frenchDate,
  frenchMonth,
  signedEuros,
  table,
} from '../format.js'
import { ACCOUNT_TYPE_LABELS } from './labels.js'
import type { ApiClient } from '../api/client.js'
import { getUnlessOff } from '../api/modules.js'
import { defineTool } from './tool.js'
import { SKILL_VERSION_PATTERN } from '../skill.js'

/** Bank accounts (`BANK_ACCOUNT_TYPES`): the « libre » total is theirs. */
const BANK_TYPES: DashboardAccountDto['type'][] = ['checking', 'savings']

/** « dont 450 € dans des enveloppes · 1 230 € libre » (#522), as the API counts it. */
function envelopesPart(split: AccountEnvelopesDto | undefined): string {
  if (split === undefined) return ''
  const held = `dont ${euros(split.allocatedCents)} dans des enveloppes`
  if (split.shortfallCents > 0) {
    return ` · ${held} · il manque ${euros(split.shortfallCents)} pour couvrir les enveloppes`
  }
  return split.freeCents === null
    ? ` · ${held}`
    : ` · ${held} · ${euros(split.freeCents)} libre`
}

/** `INVESTMENT_ACCOUNT_TYPES`: the dashboard's « placements » group. */
const INVESTMENT_TYPES: DashboardAccountDto['type'][] = [
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
  'crypto',
]

/** Last day of a `YYYY-MM` month (calendar only, no time zone). */
function monthEndDate(month: string): string {
  const [year, m] = month.split('-').map(Number)
  const day = new Date(Date.UTC(year!, m!, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

/** `months + 1` month ends, so the change spans the whole period. */
function historyQueryOf(
  months: number | undefined,
): DashboardControllerHistoryData['query'] | undefined {
  return months === undefined ? undefined : { months: months + 1 }
}

/**
 * Records the Skill version Claude holds on this access (#1057), so the app
 * can say when claude.ai keeps an old copy. Best effort: a malformed version
 * or a refusal never stops the overview.
 */
async function reportSkill(api: ApiClient, version: string): Promise<void> {
  if (!SKILL_VERSION_PATTERN.test(version)) return
  try {
    await api.send('PUT', '/api/assistant/skill-version', { version })
  } catch {
    // The overview matters more than the report.
  }
}

/** Every envelope, archived too; none while their module is off (#982). */
function envelopesOf(api: ApiClient): Promise<EnvelopeSummaryDto[]> {
  return getUnlessOff(api, '/api/envelopes', {
    fallback: [],
    query: { includeArchived: true },
  })
}

/**
 * Month ends of net worth over `months` months (#525), from
 * `GET /api/dashboard/history`: `months + 1` entries so the change spans the
 * whole period; the last one is the current month, as of today.
 */
function historyPart(months: number, data: DashboardHistoryDto): string[] {
  const split = (m: HistoryMonthDto) => {
    const investments = m.accounts
      .filter((a) => INVESTMENT_TYPES.includes(a.type))
      .reduce((sum, a) => sum + a.balanceCents, 0)
    const total = m.netWorthCents ?? 0
    return { investments, cash: total - investments }
  }
  const known = data.months.filter((m) => m.netWorthCents !== null)
  const first = known[0]
  const last = data.months[data.months.length - 1]
  const lines = ['', `Historique du patrimoine sur ${months} mois :`]
  if (!first || !last || last.netWorthCents === null) {
    lines.push('Aucun solde connu sur la période.')
    return lines
  }
  const since =
    first === data.months[0]
      ? `fin ${frenchMonth(first.month)}`
      : `fin ${frenchMonth(first.month)}, premier solde connu`
  lines.push(
    `Évolution depuis ${since} : ${signedEuros(last.netWorthCents - first.netWorthCents!)} (de ${euros(first.netWorthCents!)} à ${euros(last.netWorthCents)}). La dernière ligne est le mois en cours, au chiffre d'aujourd'hui.`,
    '',
    table(
      ['Fin de mois', 'Patrimoine', 'Liquidités', 'Placements'],
      data.months.map((m) => {
        const label =
          m === last
            ? `${frenchMonth(m.month)} (aujourd'hui)`
            : frenchDate(monthEndDate(m.month))
        if (m.netWorthCents === null) return [label, 'inconnu', '', '']
        const { cash, investments } = split(m)
        return [label, euros(m.netWorthCents), euros(cash), euros(investments)]
      }),
    ),
  )
  return lines
}

function accountLine(
  account: DashboardAccountDto,
  split?: AccountEnvelopesDto,
): string {
  const parts = [ACCOUNT_TYPE_LABELS[account.type], account.institution]
    .filter(Boolean)
    .join(', ')
  const balance =
    account.balanceCents === null
      ? 'solde inconnu'
      : `${euros(account.balanceCents)} au ${frenchDate(account.balanceDate)}`
  const stale = account.stale ? ' — pas à jour' : ''
  return `- ${account.name} (${parts}) : ${balance}${envelopesPart(split)}${stale}`
}

export const accountsOverviewTool = defineTool({
  name: 'accounts_overview',
  title: 'Comptes et patrimoine',
  description:
    'Net worth (total, cash, investments) and change since the last month end; each open account with latest balance, date (stale flagged) and « libre » (balance − envelopes). `months`: net worth month ends. Call first: the account names tools accept.',
  inputSchema: {
    months: z
      .number()
      .int()
      .min(1)
      .max(120)
      .optional()
      .describe('Net worth history over this many months, e.g. 12, 36, 120.'),
    skill: z
      .string()
      .max(40)
      .optional()
      .describe('The Capi Skill version, once (Skill).'),
  },
  async run({ api }, args) {
    if (args.skill !== undefined) await reportSkill(api, args.skill)
    const historyQuery = historyQueryOf(args.months)
    const [overview, envelopes, history] = await Promise.all([
      api.get<DashboardOverviewDto>('/api/dashboard/overview'),
      envelopesOf(api),
      historyQuery === undefined
        ? undefined
        : api.get<DashboardHistoryDto>('/api/dashboard/history', historyQuery),
    ])
    const { netWorth, accounts } = overview
    // One request per account holding envelopes, so « libre » is the API's.
    const holding = new Set(
      envelopes.flatMap((e) =>
        e.accounts.filter((a) => a.amountCents !== 0).map((a) => a.accountId),
      ),
    )
    const splits = new Map(
      await Promise.all(
        accounts
          .filter((a) => holding.has(a.id))
          .map(
            async (a) =>
              [
                a.id,
                await api.get<AccountEnvelopesDto>(
                  `/api/accounts/${encodeURIComponent(a.id)}/envelopes`,
                ),
              ] as const,
          ),
      ),
    )
    const lines = [
      `Patrimoine net : ${euros(netWorth.totalCents)} (liquidités ${euros(netWorth.cashCents)}, placements ${euros(netWorth.investmentsCents)}).`,
    ]
    if (netWorth.previousMonthEndCents !== null) {
      lines.push(
        `Fin ${frenchMonth(netWorth.previousMonthEnd)} (${frenchDate(netWorth.previousMonthEnd)}) : ${euros(netWorth.previousMonthEndCents)}, soit ${signedEuros(netWorth.totalCents - netWorth.previousMonthEndCents)} depuis.`,
      )
    }
    if (netWorth.unknownBalanceCount > 0) {
      lines.push(
        `${netWorth.unknownBalanceCount} compte(s) sans solde connu, exclus du total.`,
      )
    }
    for (const [group, title] of [
      ['cash', 'Liquidités'],
      ['investments', 'Placements'],
    ] as const) {
      const inGroup = accounts.filter((a) => a.group === group)
      if (inGroup.length === 0) continue
      const total = inGroup.reduce((sum, a) => sum + (a.balanceCents ?? 0), 0)
      lines.push(
        '',
        `${title} (${eurosOrUnknown(total)}) :`,
        ...inGroup.map((a) => accountLine(a, splits.get(a.id))),
      )
    }
    // Always given (#528), so the Skill never has Claude add balances up.
    const bank = accounts.filter(
      (a) => BANK_TYPES.includes(a.type) && a.balanceCents !== null,
    )
    if (bank.length > 0) {
      const free = bank.reduce(
        (sum, a) => sum + (splits.get(a.id)?.freeCents ?? a.balanceCents ?? 0),
        0,
      )
      lines.push(
        '',
        `Libre sur les comptes bancaires (soldes moins enveloppes, déjà comptées dans le patrimoine) : ${euros(free)}.`,
      )
    }
    if (accounts.length === 0) lines.push('', 'Aucun compte ouvert.')
    if (history !== undefined && args.months !== undefined) {
      lines.push(...historyPart(args.months, history))
    }
    return lines.join('\n')
  },
})
