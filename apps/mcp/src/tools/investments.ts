/**
 * Investment accounts (#104): what Claude needs before importing statement
 * values found in the owner's documents (Google Drive folder, read by Claude,
 * never by the app).
 */
import { z } from 'zod'
import type {
  AccountDto,
  AccountHoldingsDto,
  AccountType,
  CryptoPendingDto,
  CryptoPendingItemDto,
  DividendsDto,
  InvestmentAccountSummaryDto,
  InvestmentsSummaryDto,
  PositionsDto,
} from '../api/types.js'
import type { ApiClient } from '../api/client.js'
import {
  euros,
  frenchDate,
  parisToday,
  percent,
  signedEuros,
} from '../format.js'
import { frenchQuantity, isZeroQuantity } from '../quantity.js'
import { ACCOUNT_TYPE_LABELS } from './labels.js'
import { listAccounts, normalize, pickAccount } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'

/** Account types valued by dated snapshots rather than transactions. */
export const INVESTMENT_TYPES = [
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
  'crypto',
] as const satisfies readonly AccountType[]

export function isInvestment(account: Pick<AccountDto, 'type'>): boolean {
  return (INVESTMENT_TYPES as readonly AccountType[]).includes(account.type)
}

/** Types holding lines by ISIN (ADR 0006): a PEA and a compte-titres (#414). */
export const POSITION_TYPES = [
  'brokerage',
  'securities',
] as const satisfies readonly AccountType[]

export function takesPositions(type: AccountType): boolean {
  return (POSITION_TYPES as readonly AccountType[]).includes(type)
}

const CRYPTO_SOURCE_LABELS = {
  manual: 'saisie manuelle',
  exchange: 'plateforme',
  wallet: 'portefeuille synchronisé',
} as const

/**
 * The open investment account named `input`. An archived or non-investment
 * account stops the tool before anything is written.
 */
export async function resolveInvestmentAccount(
  api: ApiClient,
  input: string,
): Promise<AccountDto> {
  const accounts = (await listAccounts(api)).filter(isInvestment)
  if (accounts.length === 0) {
    throw new ToolInputError(
      "Aucun compte de placement : créez-le d'abord dans l'application (voir create_investment_account).",
    )
  }
  const account = pickAccount(accounts, input)
  if (account.archivedAt) {
    throw new ToolInputError(
      `Le compte ${account.name} est archivé : restaurez-le dans l'application pour le mettre à jour. Rien n'a été modifié.`,
    )
  }
  return account
}

function sourceLabel(account: AccountDto | undefined): string | null {
  if (!account || account.type !== 'crypto' || !account.cryptoSource) {
    return null
  }
  const label = CRYPTO_SOURCE_LABELS[account.cryptoSource]
  return account.cryptoProvider ? `${label} ${account.cryptoProvider}` : label
}

function accountLine(
  row: InvestmentAccountSummaryDto,
  account: AccountDto | undefined,
): string {
  const details = [
    ACCOUNT_TYPE_LABELS[row.type],
    row.institution,
    sourceLabel(account),
  ]
    .filter(Boolean)
    .join(', ')
  if (row.valueCents === null || row.valueDate === null) {
    return `- ${row.name} (${details}) : aucune valeur enregistrée — tous les relevés sont à importer`
  }
  const crypto = row.type === 'crypto'
  // Coins of unknown cost (#373): named, out of the investi and the result.
  const unknownCosts =
    row.unknownCost.length > 0
      ? `, hors ${row.unknownCost
          .map((coin) => `${frenchQuantity(coin.quantity)} ${coin.symbol}`)
          .join(', ')} sans coût connu (à préciser dans l'application)`
      : !crypto && row.unknownCostCount > 0
        ? `, dont ${row.unknownCostCount} virement(s) de montant inconnu`
        : ''
  const realised =
    row.realised && row.realised.count > 0
      ? `, plus-value réalisée ${signedEuros(row.realised.yearCents)} cette année (${signedEuros(row.realised.totalCents)} en tout${
          row.realised.unknownCount > 0
            ? `, ${row.realised.unknownCount} vente(s) au coût inconnu`
            : ''
        })`
      : ''
  const gain =
    row.gainCents === null
      ? ''
      : `, résultat ${signedEuros(row.gainCents)}${
          row.returnRate === null ? '' : ` (${percent(row.returnRate)})`
        }`
  const contributions =
    row.contributionsCents === null
      ? crypto
        ? `, montant investi inconnu${unknownCosts}`
        : ', montant investi inconnu (set_invested_amount)'
      : `, investi ${euros(row.contributionsCents)}${gain}${unknownCosts}`
  const age =
    row.daysSinceLatest === null ? '' : ` (il y a ${row.daysSinceLatest} j)`
  const stale = row.stale
    ? ` — PAS À JOUR (relevé attendu tous les ${row.staleAfterDays} j)`
    : ''
  return `- ${row.name} (${details}) : dernière valeur ${euros(row.valueCents)} au ${frenchDate(row.valueDate)}${age}${contributions}${realised}${stale}`
}

/** A PEA's or a compte-titres' lines as of today, one per security, then its cash. */
export function positionLines(data: PositionsDto | undefined): string[] {
  if (!data || (data.lines.length === 0 && data.cashCents === 0)) return []
  const lines = data.lines.map((line) => {
    const value =
      line.valueCents === null
        ? 'sans cours'
        : `${euros(line.valueCents)} (cours ${frenchQuantity(line.priceEur!)} € au ${frenchDate(line.priceDay!)})`
    const result =
      line.gainCents === null
        ? line.unitCostEur === null
          ? ', PRU inconnu'
          : ''
        : `, PRU ${frenchQuantity(line.unitCostEur!)} €, résultat ${signedEuros(line.gainCents)}`
    return `  · ${line.name} (${line.isin}) : ${frenchQuantity(line.quantity)} parts, ${value}${result}`
  })
  return [
    `  Lignes au ${frenchDate(data.asOf!)} :`,
    ...lines,
    `  · Liquidités : ${euros(data.cashCents)}`,
  ]
}

/**
 * A crypto account's assets (#523), read from the database only (#381): one
 * line per asset with its exact quantity, value, cost of the coins of known
 * cost, result and the part of unknown cost; then its places when it is held
 * at several (the labels only, never an address).
 */
export function holdingLines(data: AccountHoldingsDto | undefined): string[] {
  if (!data || data.costs.length === 0) return []
  return data.costs.map((asset) => {
    const held = data.holdings.filter((h) => h.assetId === asset.assetId)
    const priced = held.find((h) => h.priceEur !== null)
    const stale = held.find((h) => h.priceStale)
    const value =
      asset.valueCents === null || !priced
        ? 'sans cours'
        : `${euros(asset.valueCents)} (cours ${frenchQuantity(priced.priceEur!)} €${
            stale?.priceFetchedAt
              ? `, PAS À JOUR : cours du ${frenchDate(parisToday(new Date(stale.priceFetchedAt)))}`
              : ''
          })`
    const known = asset.costCents > 0 || asset.gainCents !== null
    const cost = known
      ? `, coût ${euros(asset.costCents)}${
          asset.gainCents === null
            ? ''
            : `, résultat ${signedEuros(asset.gainCents)}`
        }`
      : ''
    const unknown = isZeroQuantity(asset.unknownQuantity)
      ? ''
      : `, dont ${frenchQuantity(asset.unknownQuantity)} sans coût connu`
    const places =
      held.length > 1
        ? ` ; ${held
            .map(
              (h) =>
                `${frenchQuantity(h.quantity)} ${h.location ? `à ${h.location}` : 'sans lieu'}`,
            )
            .join(', ')}`
        : ''
    return `  · ${asset.symbol} : ${frenchQuantity(asset.quantity)}, ${value}${cost}${unknown}${places}`
  })
}

/**
 * A compte-titres' dividends (#414, #535): information only, never in a
 * value, an invested amount or a statistic. With `detail`, each one of the
 * last twelve months (newest first).
 */
export function dividendLines(
  data: DividendsDto | undefined,
  today: string,
  detail = false,
): string[] {
  if (!data || data.dividends.length === 0) return []
  const lines = [
    `  Dividendes sur 12 mois : ${euros(data.last12MonthsCents)} (${euros(data.totalCents)} en tout ; information seulement, hors valeur et investi)`,
  ]
  if (!detail) return lines
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`
  for (const d of data.dividends.filter((d) => d.paidOn > yearAgo)) {
    const security = d.securityName
      ? ` · ${d.securityName}${d.isin ? ` (${d.isin})` : ''}`
      : d.isin
        ? ` · ${d.isin}`
        : ''
    lines.push(
      `  · ${frenchDate(d.paidOn)} : ${euros(d.amountCents)}${security}`,
    )
  }
  return lines
}

function day(iso: string): string {
  return frenchDate(parisToday(new Date(iso)))
}

/** « D’où viennent ces 0,1 BTC ? », the app's own question (#373). */
function pendingQuestion(item: CryptoPendingItemDto): string {
  const coins = `${frenchQuantity(item.quantity)} ${item.symbol}`
  if (item.type === 'opening') {
    return `Prix de revient de vos ${coins} arrivés avant le ${day(item.at)} ? (lus à la première lecture)`
  }
  const verb = item.type === 'arrival' ? 'arrivés' : 'partis'
  const from = day(item.from)
  const to = day(item.at)
  const when = from === to ? `le ${to}` : `entre le ${from} et le ${to}`
  return item.type === 'arrival'
    ? `D’où viennent ces ${coins} ? (${verb} ${when})`
    : `Où sont partis ces ${coins} ? (${verb} ${when})`
}

/**
 * A crypto account's « À préciser » (#373, #535): their number, and with
 * `detail` each question with what could be its other side (account names,
 * quantities and days only, never an address or a hash).
 */
export function pendingLines(
  data: CryptoPendingDto | undefined,
  detail = false,
): string[] {
  if (!data || data.items.length === 0) return []
  const lines = [
    `  À préciser : ${data.items.length} mouvement(s) à expliquer dans l'application (page du compte › « À préciser »)${detail ? ' :' : ''}`,
  ]
  if (!detail) return lines
  for (const item of data.items) {
    lines.push(`  · ${pendingQuestion(item)}`)
    const candidates = item.candidates.map(
      (c) =>
        `${c.accountName}, ${frenchQuantity(c.quantity)} ${item.symbol} le ${day(c.at)}`,
    )
    if (candidates.length > 0) {
      lines.push(`    peut-être : ${candidates.join(' ; ')}`)
    }
  }
  return lines
}

export const listInvestmentAccountsTool = defineTool({
  name: 'list_investment_accounts',
  title: 'Comptes de placement',
  description:
    "Open investment accounts (PEA, compte-titres, life insurance, employee savings, crypto): institution, crypto source, last value and date, invested amount with result and rate (crypto: cost of the coins held, unknown costs apart, realised gain), stale ones; a PEA's or compte-titres' lines (ISIN, quantity, value, PRU, result, cash) and dividends over 12 months (information only); a crypto account's assets and its « À préciser » count (answered in the app). With `account`: that account, its dividends of the year and each « À préciser » question. Call it before importing statement values (only documents after the last snapshot); it gives the names the investment write tools accept.",
  inputSchema: {
    account: z
      .string()
      .max(100)
      .optional()
      .describe('An investment account, for its detail.'),
  },
  async run({ api, now }, args) {
    const [summary, accounts] = await Promise.all([
      api.get<InvestmentsSummaryDto>('/api/investments/summary'),
      listAccounts(api),
    ])
    if (summary.accounts.length === 0) {
      return "Aucun compte de placement ouvert. Pour en ajouter un, voir create_investment_account (la création se fait dans l'application)."
    }
    const byId = new Map(accounts.map((a) => [a.id, a]))
    const detail = args.account !== undefined
    let rows = summary.accounts
    if (args.account !== undefined) {
      const open = accounts.filter((a) => rows.some((row) => row.id === a.id))
      const picked = pickAccount(open, args.account)
      rows = rows.filter((row) => row.id === picked.id)
    }
    const today = parisToday(now())
    // The lines of a PEA or a compte-titres (ADR 0006, #413, #414), under
    // its row.
    const withLines = rows.filter((row) => takesPositions(row.type))
    const positions = new Map(
      await Promise.all(
        withLines.map(
          async (row) =>
            [
              row.id,
              await api.get<PositionsDto>(`/api/accounts/${row.id}/positions`),
            ] as const,
        ),
      ),
    )
    // A compte-titres' dividends (#414, #535): information only.
    const dividends = new Map(
      await Promise.all(
        rows
          .filter((row) => row.type === 'securities')
          .map(
            async (row) =>
              [
                row.id,
                await api.get<DividendsDto>(
                  `/api/accounts/${row.id}/dividends`,
                ),
              ] as const,
          ),
      ),
    )
    const cryptoRows = rows.filter((row) => row.type === 'crypto')
    // A crypto account's « À préciser » (#373, #535).
    const pending = new Map(
      await Promise.all(
        cryptoRows.map(
          async (row) =>
            [
              row.id,
              await api.get<CryptoPendingDto>(
                `/api/accounts/${row.id}/crypto-pending`,
              ),
            ] as const,
        ),
      ),
    )
    // A crypto account's assets (#523): stored prices only, never a refresh.
    const holdings = new Map(
      await Promise.all(
        cryptoRows.map(
          async (row) =>
            [
              row.id,
              await api.get<AccountHoldingsDto>(
                `/api/accounts/${row.id}/holdings`,
              ),
            ] as const,
        ),
      ),
    )
    const stale = rows.filter((a) => a.stale || a.valueCents === null)
    const lines = [
      ...(detail
        ? []
        : [
            `Placements : ${euros(summary.totals.valueCents)} au total (dernières valeurs connues).`,
            '',
          ]),
      ...rows.flatMap((row) => [
        accountLine(row, byId.get(row.id)),
        ...positionLines(positions.get(row.id)),
        ...dividendLines(dividends.get(row.id), today, detail),
        ...holdingLines(holdings.get(row.id)),
        ...pendingLines(pending.get(row.id), detail),
      ]),
    ]
    if (detail) return lines.join('\n')
    lines.push(
      '',
      stale.length > 0
        ? `À mettre à jour : ${stale.map((a) => a.name).join(', ')}.`
        : 'Tous les comptes ont une valeur récente.',
    )
    const archived = accounts.filter((a) => isInvestment(a) && a.archivedAt)
    if (archived.length > 0) {
      lines.push(
        `Archivés (non modifiables) : ${archived.map((a) => a.name).join(', ')}.`,
      )
    }
    return lines.join('\n')
  },
})

const TYPE_HINTS: Record<(typeof INVESTMENT_TYPES)[number], string> = {
  brokerage: 'PEA',
  securities: 'Compte-titres',
  life_insurance: 'Assurance vie',
  employee_savings: 'Épargne salariale',
  crypto: 'Crypto, source « Saisie manuelle »',
}

export const INVESTMENT_TYPE_DESCRIPTION =
  'brokerage = PEA (plan d’épargne en actions), securities = compte-titres ordinaire (CTO), life_insurance = assurance vie, employee_savings = PEE / PERCO / épargne salariale, crypto = crypto exchange or wallet.'

/** Normalized names of every account (archived ones included), for duplicates. */
export function findSameName(
  accounts: AccountDto[],
  name: string,
): AccountDto | undefined {
  const wanted = normalize(name)
  return accounts.find((a) => normalize(a.name) === wanted)
}

export function typeHint(type: (typeof INVESTMENT_TYPES)[number]): string {
  return TYPE_HINTS[type]
}
