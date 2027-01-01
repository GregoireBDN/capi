import {
  readCoins,
  readQuantityText,
  readSummary,
  readWarnings,
} from '@capi/shared/crypto-imports'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { CircleAlertIcon } from 'lucide-react'
import type { CryptoImportDto } from '#/api/types.gen'
import type { Asset } from '../AssetPicker'
import { ExportLines, UnmappedTicker } from '../ExportPreview'
import { CoinCard } from './CoinCard'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'
import { Failure } from './WaysStep'

/**
 * « Capi a lu » (#1954): what the file adds up to, before anything is
 * written: the coins, how many operations and since when, what is missing,
 * and the coins it could not name.
 */
export function ReadStep({
  place,
  detail,
  choices,
  onChoose,
  busy,
  failure,
  onDone,
  onBack,
}: {
  place: CryptoPlace | null
  detail: CryptoImportDto
  /** The coins chosen for the names nobody knows, by name. */
  choices: Record<string, Asset>
  onChoose: (ticker: string, asset: Asset | undefined) => void
  busy: boolean
  failure: string | null
  onDone: () => void
  onBack: () => void
}) {
  const coins = readCoins(detail.holdings)
  const warnings = readWarnings(detail)
  return (
    <AddPage
      title="Capi a lu"
      mark={place && <PlaceMark place={place} />}
      onBack={onBack}
      next={{
        label: detail.counts.new === 0 ? 'Continuer' : 'Ajouter',
        busy,
        onSelect: onDone,
      }}
    >
      <p className="text-muted-foreground -mt-1">{readSummary(detail)}</p>
      {coins.length > 0 && (
        <CoinCard
          label="Ce que Capi a lu"
          coins={coins.map((coin) => ({
            id: coin.assetId ?? coin.symbol,
            symbol: coin.symbol,
            name: coin.name ?? coin.symbol,
            detail: readQuantityText(coin),
          }))}
        />
      )}
      {detail.unmappedTickers.length > 0 && (
        <section className="card-surface rounded-card px-4 py-2">
          <h2 className="pt-2 text-[17px] font-semibold">C’est quoi&nbsp;?</h2>
          <ul>
            {detail.unmappedTickers.map((ticker) => (
              <UnmappedTicker
                key={ticker}
                ticker={ticker}
                choice={choices[ticker]}
                onChoose={(asset) => onChoose(ticker, asset)}
              />
            ))}
          </ul>
        </section>
      )}
      {warnings.length > 0 && (
        <ul className="card-surface rounded-card space-y-2 p-4 text-[15px] leading-snug">
          {warnings.map((text) => (
            <li key={text} className="flex gap-2">
              <CircleAlertIcon
                aria-hidden
                className="text-warning mt-px size-[18px] shrink-0"
              />
              {text}
            </li>
          ))}
        </ul>
      )}
      {detail.rows.length > 0 && (
        <div className="card-surface rounded-card px-4 py-1">
          <ExportLines rows={detail.rows} />
        </div>
      )}
      <Failure text={failure} />
    </AddPage>
  )
}
