import { formatShortMonth } from './calendar'
import { assetColor } from './crypto-colors'
import { coins, formatPriceAge, formatQuantity } from './crypto-format'
import { DAY_MS } from './durations'
import { formatCents, formatSignedWholeEuros } from './money'

/*
 * What the Crypto page (#295) says about its figures and accounts, on the
 * web and in the phone app: pure functions, tested on their own. Nothing is
 * computed that the API gives.
 */

/** « 55 % », « < 1 % ». */
export function shareText(valueCents: number, totalCents: number): string {
  const share = (valueCents / totalCents) * 100
  return share > 0 && share < 1 ? '< 1 %' : `${Math.round(share)} %`
}

export interface SplitPart {
  key: string
  label: string
  valueCents: number
  color: string
}

/** An asset as the split reads it (a wallet's, or the portfolio's). */
export interface SplitAsset {
  assetId: string
  symbol: string
  valueCents: number | null
}

/**
 * The colours of the split for the assets without one of their own
 * (`crypto-colors`), by weight; each app gives its own.
 */
export interface SplitPalette {
  /** The largest parts' colours, in turn. */
  parts: readonly string[]
  /** Once `parts` are all taken. */
  last: string
  /** « Autres », and the euros waiting. */
  other: string
}

/** The four largest assets, then « Autres ». */
export function splitParts(
  assets: readonly SplitAsset[],
  palette: SplitPalette,
): SplitPart[] {
  const valued = assets.filter(
    (asset): asset is SplitAsset & { valueCents: number } =>
      asset.valueCents !== null && asset.valueCents > 0,
  )
  const top = valued.slice(0, valued.length > 5 ? 4 : 5)
  const rest = valued.slice(top.length)
  // A coin's own colour when it has one (its badge has it too) and no larger
  // part took it, else the next colour of the palette.
  const taken = new Set<string>()
  let next = 0
  const colorOf = (symbol: string) => {
    const own = assetColor(symbol)
    if (own && !taken.has(own)) {
      taken.add(own)
      return own
    }
    return palette.parts[next++] ?? palette.last
  }
  return [
    ...top.map((asset) => ({
      key: asset.assetId,
      label: asset.symbol,
      valueCents: asset.valueCents,
      color: colorOf(asset.symbol),
    })),
    ...(rest.length > 0
      ? [
          {
            key: 'others',
            label: 'Autres',
            valueCents: rest.reduce((sum, asset) => sum + asset.valueCents, 0),
            color: palette.other,
          },
        ]
      : []),
  ]
}

/** The split on the page's card: the coins, then the euros waiting. */
export function heroParts(
  portfolio: {
    assets: readonly SplitAsset[]
    totals: { fiatCents: number }
  },
  palette: SplitPalette,
): SplitPart[] {
  const fiat = portfolio.totals.fiatCents
  return [
    ...splitParts(portfolio.assets, palette),
    ...(fiat > 0
      ? [{ key: 'fiat', label: '€', valueCents: fiat, color: palette.other }]
      : []),
  ]
}

/** A part's name read aloud. */
export const partName = (part: SplitPart) =>
  part.label === '€' ? 'Euros' : part.label

/**
 * What the coins gained since bought, and at what rate. Null when the cost
 * is unknown. The euros waiting on the exchanges are never « invested »
 * (#373).
 */
export function sinceBought(totals: {
  investedCents: number | null
  fiatCents: number
  gainCents: number | null
}): { gainCents: number; rate: number } | null {
  const invested =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  const gain = totals.gainCents
  if (invested === null || invested <= 0 || gain === null) return null
  return { gainCents: gain, rate: gain / invested }
}

export interface WorthPoint {
  cents: number
  /** « Fin oct. 2026 », « Aujourd’hui ». */
  label: string
}

/** Each past month end's crypto value, the months without any left out. */
export function cryptoMonthEnds(
  months: readonly {
    month: string
    accounts: readonly { type: string; balanceCents: number }[]
  }[],
): WorthPoint[] {
  return months.slice(0, -1).flatMap((month) => {
    const crypto = month.accounts.filter((a) => a.type === 'crypto')
    return crypto.length === 0
      ? []
      : [
          {
            cents: crypto.reduce((sum, a) => sum + a.balanceCents, 0),
            label: `Fin ${formatShortMonth(month.month)}`,
          },
        ]
  })
}

export const CRYPTO_PERIODS = [
  { value: 6, label: '6 mois' },
  { value: 12, label: '1 an' },
  { value: 24, label: '2 ans' },
] as const

export type CryptoPeriod = (typeof CRYPTO_PERIODS)[number]['value']

/**
 * The page's curve: the month ends of the period picked, today's value
 * last. A longer period is offered only once the data goes past the shorter
 * one.
 */
export function cryptoCurve(
  ends: readonly WorthPoint[],
  valueCents: number,
  picked: CryptoPeriod,
) {
  const periods = CRYPTO_PERIODS.filter(
    (_, i) => i === 0 || ends.length > CRYPTO_PERIODS[i - 1].value,
  )
  const period = periods.some((p) => p.value === picked)
    ? picked
    : periods[periods.length - 1].value
  const points: WorthPoint[] = [
    ...ends.slice(-period),
    { cents: valueCents, label: 'Aujourd’hui' },
  ]
  return { periods, period, points }
}

/** An asset of the portfolio, as its card reads it. */
export interface CardAsset {
  name: string
  symbol: string
  quantity: string
  valueCents: number | null
  investedCents: number | null
  gainCents: number | null
}

/** What an asset gained since bought, null when its cost is unknown. */
export const assetGain = (asset: CardAsset) =>
  asset.investedCents === null ? null : asset.gainCents

/** An asset's card read aloud. */
export function assetLabel(asset: CardAsset): string {
  const gain = assetGain(asset)
  return [
    asset.name,
    asset.valueCents === null ? 'sans cours' : formatCents(asset.valueCents),
    `${formatQuantity(asset.quantity)} ${asset.symbol}`,
    gain !== null && `${formatSignedWholeEuros(gain)} depuis l’achat`,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * The cards under the figure: the priced assets, the euros waiting, then
 * the assets without a price; `shareOf` is a value's share of the whole.
 */
export function assetCards<
  TAsset extends { valueCents: number | null },
>(portfolio: { assets: readonly TAsset[]; totals: { fiatCents: number } }) {
  const priced = portfolio.assets.filter((asset) => asset.valueCents !== null)
  const unpriced = portfolio.assets.filter((asset) => asset.valueCents === null)
  const fiatCents = portfolio.totals.fiatCents
  const total =
    priced.reduce((sum, asset) => sum + (asset.valueCents ?? 0), 0) +
    Math.max(fiatCents, 0)
  return {
    priced,
    unpriced,
    fiatCents,
    shareOf: (cents: number | null) =>
      cents === null || total <= 0 ? null : cents / total,
  }
}

/**
 * An account's share of an asset it holds, null when it holds it all or a
 * value is missing.
 */
export function placeShare(
  asset: { valueCents: number | null; places: readonly unknown[] },
  place: { valueCents: number | null },
): number | null {
  return asset.valueCents &&
    place.valueCents !== null &&
    asset.places.length > 1
    ? place.valueCents / asset.valueCents
    : null
}

/** « Dont 0,1 BTC sans coût connu, hors résultat », or nothing to say. */
export function unknownCostNote(asset: {
  symbol: string
  valueCents: number | null
  investedCents: number | null
  unknownQuantity: string
}): string | null {
  return asset.valueCents !== null &&
    asset.investedCents !== null &&
    /[1-9]/.test(asset.unknownQuantity)
    ? `Dont ${coins({ quantity: asset.unknownQuantity, symbol: asset.symbol })} sans coût connu, hors résultat`
    : null
}

/** Why an asset has no value, or nothing to say. */
export function unpricedNote(asset: {
  valueCents: number | null
  priceable: boolean
}): string | null {
  if (asset.valueCents !== null) return null
  return asset.priceable
    ? 'Pas encore de cours : il ne compte pas dans le total.'
    : 'Jeton sans cours : il ne compte pas dans le total.'
}

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
})

/** « il y a 3 h » within a week, « le 12 oct. » before. */
export function ageText(iso: string, now: Date): string {
  const days = (now.getTime() - Date.parse(iso)) / DAY_MS
  return days < 7
    ? formatPriceAge(iso, now)
    : `le ${dayFormat.format(new Date(iso)).replace(/^1 /, '1er ')}`
}

/** An exchange whose last export is older than this asks for a new one. */
const EXPORT_STALE_DAYS = 31

export interface AccountFreshness {
  /** Second line of the row: the kind and how fresh it is. */
  text: string
  /**
   * The same on a narrow row, where the badge says the kind: how fresh it
   * is only (« il y a 3 h », « le 10 nov. »), one short line on a phone.
   */
  short: string
  /** What happened on that day, drawn as a small icon before `short`. */
  event: 'export' | 'read' | 'edit'
  /** Under the value, in the warning tone: what to do (null when fine). */
  warning: string | null
}

/** A crypto account of the portfolio, as its row reads it. */
export interface PortfolioAccount {
  source: 'exchange' | 'wallet' | 'manual' | null
  updatedAt: string | null
  sync: { enabled: boolean; syncing: boolean; failedAt: string | null } | null
}

/**
 * « Où sont mes cryptos » : how each account is fed and how fresh it is
 * (an exchange's last export, a wallet's last read, a manual line's last
 * edit), and what wants doing.
 */
export function accountFreshness(
  account: PortfolioAccount,
  now: Date,
): AccountFreshness {
  const at = account.updatedAt
  if (account.source === 'exchange') {
    if (at === null) {
      return {
        text: 'Plateforme · aucun export',
        short: 'aucun export',
        event: 'export',
        warning: 'à importer',
      }
    }
    const old = now.getTime() - Date.parse(at) > EXPORT_STALE_DAYS * DAY_MS
    return {
      text: `Plateforme · export importé ${ageText(at, now)}`,
      short: ageText(at, now),
      event: 'export',
      warning: old ? 'à mettre à jour' : null,
    }
  }
  if (account.source === 'wallet') {
    const sync = account.sync
    if (sync && !sync.enabled) {
      return {
        text: at
          ? `Wallet · lu ${ageText(at, now)}, synchro désactivée`
          : 'Wallet · synchro désactivée',
        short: 'sans synchro',
        event: 'read',
        warning: null,
      }
    }
    // A sync running in the background (#381): said in place.
    if (sync?.syncing)
      return {
        text: 'Wallet · lecture en cours…',
        short: 'lecture…',
        event: 'read',
        warning: null,
      }
    if (at === null) {
      return {
        text: 'Wallet · jamais lu',
        short: 'jamais lu',
        event: 'read',
        warning: 'à lire',
      }
    }
    return {
      text: `Wallet · lu ${ageText(at, now)}`,
      short: ageText(at, now),
      event: 'read',
      warning: sync?.failedAt ? 'lecture en échec' : null,
    }
  }
  return {
    text: at
      ? `Saisie manuelle · modifiée ${ageText(at, now)}`
      : 'Saisie manuelle · vide',
    short: at ? ageText(at, now) : 'vide',
    event: 'edit',
    warning: null,
  }
}

const rateSize = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
})

/**
 * `0.042` → « +4,2 % », `-0.1` → « -10 % », `0` → « 0 % ». The sign is
 * written here: the iPhone's engine (Hermes) ignores `signDisplay`.
 */
export function formatSignedRate(ratio: number): string {
  const text = rateSize.format(Math.abs(ratio))
  if (!/[1-9]/.test(text)) return text
  return (ratio > 0 ? '+' : '-') + text
}

/** The portfolio, as « Actualiser » and its status line read it. */
export interface RefreshablePortfolio {
  priceApiEnabled: boolean
  walletSyncEnabled: boolean
  refreshFailed?: boolean
  accounts: readonly PortfolioAccount[]
}

const hasWallet = (portfolio: RefreshablePortfolio) =>
  portfolio.accounts.some((account) => account.source === 'wallet')

/** « Actualiser » is offered when prices or a wallet can be read. */
export const canRefresh = (portfolio: RefreshablePortfolio) =>
  portfolio.priceApiEnabled ||
  (portfolio.walletSyncEnabled && hasWallet(portfolio))

/**
 * While « Actualiser » or the live step runs: what it reads. Null when
 * nothing is being read.
 */
export function busyText(
  portfolio: RefreshablePortfolio,
  refreshing: boolean,
  live: boolean,
): string | null {
  const syncing = portfolio.accounts.some((account) => account.sync?.syncing)
  if (!refreshing && !live && !syncing) return null
  if (refreshing && portfolio.walletSyncEnabled && hasWallet(portfolio))
    return 'Lecture des wallets et des cours…'
  return syncing && !live && !refreshing
    ? 'Lecture des wallets…'
    : 'Actualisation des cours…'
}

/** What « Actualiser » answers, and whether it went well. */
export function refreshedToast(result: RefreshablePortfolio): {
  ok: boolean
  text: string
} {
  if (result.refreshFailed)
    return {
      ok: false,
      text: 'Cours non actualisés : le service ne répond pas.',
    }
  const failedWallet = result.accounts.some(
    (account) => account.source === 'wallet' && account.sync?.failedAt,
  )
  return failedWallet
    ? {
        ok: false,
        text: 'Un wallet n’a pas pu être lu : ses soldes précédents restent.',
      }
    : { ok: true, text: 'Cryptos actualisées' }
}

/** The same page fires the live step again at most this often (#381). */
export const LIVE_REFRESH_MIN_INTERVAL_MS = 30_000

/**
 * Whether the stored prices are still waiting for the live step (running,
 * or about to): their staleness is not news yet, so it is not said; the
 * in-place « Actualisation… » line stands for it. Said once the live step
 * failed or found nothing to ask.
 */
export function pricesSettling(
  data: { refreshDue: boolean },
  refreshing: boolean,
): boolean {
  return refreshing || data.refreshDue
}
