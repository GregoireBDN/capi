/** What sync_crypto_holdings plans for each line, and how it says it. */
import type {
  CryptoAssetDto,
  HoldingDto,
  SaveHoldingDto,
  ValuedHoldingDto,
} from '../api/types.js'
import { euros } from '../format.js'
import { canonicalQuantity, frenchQuantity } from '../quantity.js'
import { ToolInputError } from './tool.js'

export interface RequestedHolding {
  input: string
  asset: Pick<CryptoAssetDto, 'id' | 'symbol' | 'name'>
  quantity: string
  /** `undefined`: not given (kept on an existing line, unknown on a new one). */
  investedCents: number | undefined
}

export type Planned =
  | { action: 'add'; wanted: RequestedHolding }
  | { action: 'change'; wanted: RequestedHolding; current: ValuedHoldingDto }
  | { action: 'unchanged'; wanted: RequestedHolding; current: ValuedHoldingDto }
  | { action: 'zero'; current: ValuedHoldingDto }

export const ORIGIN_LABELS = {
  import: 'importée',
  sync: 'synchronisée',
  manual: 'saisie',
} as const

export function locationLabel(location: string): string {
  return location ? `« ${location} »` : 'sans emplacement'
}

/**
 * The asset `input` names: an asset the account already holds (id or ticker),
 * else the price provider's search (only the text is sent): exact id, or the
 * only ranked asset with that ticker.
 */
export async function resolveAsset(
  api: AccountHoldingsApi,
  held: ValuedHoldingDto[],
  input: string,
): Promise<RequestedHolding['asset']> {
  const wanted = input.trim().toLowerCase()
  const known = held.find(
    (h) => h.assetId === wanted || h.symbol.toLowerCase() === wanted,
  )
  if (known) {
    return { id: known.assetId, symbol: known.symbol, name: known.name }
  }
  const found = await api.searchAssets(input.trim())
  const byId = found.find((a) => a.id === wanted)
  if (byId) return byId
  const sameTicker = found.filter((a) => a.symbol.toLowerCase() === wanted)
  const ranked = sameTicker.filter((a) => a.rank !== null)
  const only =
    ranked.length === 1
      ? ranked[0]
      : sameTicker.length === 1
        ? sameTicker[0]
        : undefined
  if (only) return only
  const candidates = (sameTicker.length > 0 ? sameTicker : found)
    .slice(0, 8)
    .map((a) => `${a.name} (${a.symbol}, id ${a.id})`)
    .join(', ')
  throw new ToolInputError(
    candidates
      ? `Actif « ${input} » ambigu ou inconnu. Passez l'id exact parmi : ${candidates}. Rien n'a été modifié.`
      : `Actif « ${input} » introuvable : passez son id CoinGecko (ex. bitcoin). Rien n'a été modifié.`,
  )
}

export interface AccountHoldingsApi {
  searchAssets(q: string): Promise<CryptoAssetDto[]>
}

export function holdingBody(
  current: Pick<HoldingDto, 'assetId' | 'symbol' | 'name' | 'location'> & {
    note?: string | null
  },
  quantity: string,
  investedCents: number | null,
): SaveHoldingDto {
  return {
    assetId: current.assetId,
    symbol: current.symbol,
    name: current.name,
    quantity,
    location: current.location,
    investedCents,
    note: current.note ?? null,
  }
}

export function investedText(cents: number | null | undefined): string {
  return cents === null || cents === undefined
    ? 'investi inconnu'
    : `investi ${euros(cents)}`
}

export function plannedLine(p: Planned): string {
  switch (p.action) {
    case 'add':
      return `- ${p.wanted.asset.symbol} (${p.wanted.asset.name}) : ${frenchQuantity(p.wanted.quantity)}, ${investedText(p.wanted.investedCents)}`
    case 'change': {
      const parts: string[] = []
      if (canonicalQuantity(p.current.quantity) !== p.wanted.quantity) {
        parts.push(
          `${frenchQuantity(p.current.quantity)} → ${frenchQuantity(p.wanted.quantity)}`,
        )
      } else {
        parts.push(`quantité inchangée ${frenchQuantity(p.wanted.quantity)}`)
      }
      if (
        p.wanted.investedCents !== undefined &&
        p.wanted.investedCents !== p.current.investedCents
      ) {
        parts.push(
          `${investedText(p.current.investedCents)} → ${euros(p.wanted.investedCents)}`,
        )
      }
      return `- ${p.current.symbol} : ${parts.join(', ')}`
    }
    case 'unchanged':
      return `- ${p.current.symbol} : ${frenchQuantity(p.current.quantity)}`
    case 'zero':
      return `- ${p.current.symbol} : ${frenchQuantity(p.current.quantity)} → 0 (absent de l'export : la ligne reste, à 0, jusqu'à ce que le propriétaire la supprime dans l'application)`
  }
}
