import { coins as coinsText } from '@capi/shared/crypto-format'
import { formatWholeEuros } from '@capi/shared/money'
import { AnswerFigure, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { cryptoPortfolioQuery } from '../queries'
import { CoinCard } from './CoinCard'
import { AddPage, useInPanel } from './frame'

/** As many as a phone shows without scrolling far. */
const SHOWN = 6

/**
 * What is there, all places together (#1954): the total, each coin, then
 * « Ailleurs » for another place, as many times as one has some.
 */
export function EndStep({
  doneLabel,
  onElsewhere,
  onDone,
}: {
  /** « Terminé », or « Continuer » in the first steps. */
  doneLabel: string
  onElsewhere: () => void
  onDone: () => void
}) {
  const inPanel = useInPanel()
  const { data } = useQuery(cryptoPortfolioQuery)
  const assets = data?.assets ?? []
  const more = assets.length - SHOWN
  // No price yet: no « 0 € », which would read as worth nothing.
  const total = data?.totals.valueCents ?? 0
  return (
    <AddPage
      title={inPanel || (data && total === 0) ? 'C’est ajouté' : ''}
      next={{ label: doneLabel, onSelect: onDone }}
      other={{ label: 'Ailleurs', icon: <PlusIcon />, onSelect: onElsewhere }}
    >
      {data ? (
        <>
          {total > 0 && (
            <AnswerFigure label="Tes cryptos" value={formatWholeEuros(total)} />
          )}
          {assets.length > 0 && (
            <CoinCard
              label="Tes cryptos"
              coins={assets.slice(0, SHOWN).map((asset) => ({
                id: asset.assetId,
                symbol: asset.symbol,
                name: asset.name,
                detail: coinsText(asset),
                amount:
                  asset.valueCents === null
                    ? 'Sans prix'
                    : formatWholeEuros(asset.valueCents),
              }))}
            >
              {more > 0 && (
                <li className="text-muted-foreground px-2 py-2 text-center text-[15px]">
                  et {more} {more > 1 ? 'autres' : 'autre'}
                </li>
              )}
            </CoinCard>
          )}
        </>
      ) : (
        <Skeleton className="h-64 w-full" aria-label="Chargement" />
      )}
    </AddPage>
  )
}
