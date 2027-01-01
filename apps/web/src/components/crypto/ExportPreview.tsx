import { Alert, AlertDescription, AlertTitle, Button } from '@capi/ui'
import { formatQuantity } from '@capi/shared/crypto-format'
import {
  countOf,
  EXPORT_FORMAT_LABELS,
  formatInstant,
  lineList,
  MOVEMENT_KIND_LABELS,
  periodText,
} from '@capi/shared/crypto-imports'
import { CircleAlertIcon, PencilIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { CryptoImportDto } from '#/api/types.gen'
import { AssetPicker } from './AssetPicker'
import type { Asset } from './AssetPicker'
import { HoldingLine } from './ExchangeHoldingLine'

/** Lines of the file listed in the preview, at most. */
const SHOWN_ROWS = 100

/** Picks the price id of a ticker the API could not map. */
export function UnmappedTicker({
  ticker,
  choice,
  onChoose,
}: {
  ticker: string
  choice: Asset | undefined
  onChoose: (asset: Asset | undefined) => void
}) {
  const id = useId()
  const [picking, setPicking] = useState(false)
  return (
    <li className="space-y-2 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-[9rem] flex-1">
          <p className="font-medium">{ticker}</p>
          <p className="text-muted-foreground text-sm">
            {choice
              ? `→ ${choice.name} (${choice.symbol.toUpperCase()})`
              : 'Aucun actif associé'}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          outline
          iconStart={<PencilIcon />}
          onClick={() => setPicking((open) => !open)}
          aria-expanded={picking}
          aria-controls={id}
        >
          {choice ? 'Changer' : 'Associer un actif'}
        </Button>
      </div>
      {picking && (
        <div id={id}>
          <AssetPicker
            id={`${id}-search`}
            invalid={false}
            onPick={(asset) => {
              onChoose(asset)
              setPicking(false)
            }}
          />
        </div>
      )}
    </li>
  )
}

export function Preview({
  detail,
  choices,
  onChoose,
}: {
  detail: CryptoImportDto
  choices: Record<string, Asset>
  onChoose: (ticker: string, asset: Asset | undefined) => void
}) {
  const period = periodText(detail)
  const counts = detail.counts
  const negative = detail.holdings.filter((h) => h.status === 'negative')
  const holdings = detail.holdings
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm">
        <p className="font-medium break-all">{detail.fileName}</p>
        <p className="text-muted-foreground">
          Export {EXPORT_FORMAT_LABELS[detail.format]}
          {period && `, ${period}`}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1" aria-label="Lignes">
          <li>{countOf(counts.new, 'nouvelle ligne', 'nouvelles lignes')}</li>
          <li className="text-muted-foreground">
            {countOf(counts.duplicates, 'déjà importée', 'déjà importées')}
          </li>
          {counts.issues > 0 && (
            <li className="text-muted-foreground">
              {countOf(counts.issues, 'illisible', 'illisibles')}
            </li>
          )}
        </ul>
      </div>

      {counts.new === 0 && (
        <Alert>
          <AlertTitle>Rien de nouveau</AlertTitle>
          <AlertDescription>
            Toutes les lignes de ce fichier sont déjà importées.
          </AlertDescription>
        </Alert>
      )}

      {detail.unknownOperations.length > 0 && (
        <Alert variant="warning">
          <CircleAlertIcon />
          <AlertTitle>Opérations non reconnues</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {detail.unknownOperations.map((op) => (
                <li key={op.operation}>
                  {op.operation} ({op.count})
                </li>
              ))}
            </ul>
            <p>Leurs quantités sont tout de même comptées dans les avoirs.</p>
          </AlertDescription>
        </Alert>
      )}

      {detail.issues.length > 0 && (
        <Alert variant="warning">
          <CircleAlertIcon />
          <AlertTitle>Lignes ignorées</AlertTitle>
          <AlertDescription>
            {lineList(detail.issues.map((issue) => issue.lineNumber))} : date,
            actif ou quantité illisible.
          </AlertDescription>
        </Alert>
      )}

      {negative.length > 0 && (
        <Alert variant="warning">
          <CircleAlertIcon />
          <AlertTitle>Historique incomplet</AlertTitle>
          <AlertDescription>
            Le solde de {negative.map((h) => h.symbol).join(', ')} serait
            négatif : importez aussi les exports plus anciens. Ces actifs ne
            sont pas ajoutés aux avoirs.
          </AlertDescription>
        </Alert>
      )}

      {detail.unmappedTickers.length > 0 && (
        <section aria-labelledby="unmapped-title" className="space-y-1">
          <h3 id="unmapped-title" className="text-sm font-semibold">
            Actifs sans cours
          </h3>
          <p className="text-muted-foreground text-sm">
            Associez-les à un actif pour les ajouter aux avoirs.
          </p>
          <ul className="space-y-1">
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

      {detail.format === 'ledger_live_csv' ? (
        <p className="text-muted-foreground text-sm">
          Les avoirs du wallet restent ceux lus sur la chaîne. Ces opérations
          remplacent les mouvements observés entre deux lectures : rien n’est
          compté deux fois. Les retraits d’une plateforme portant la même
          transaction y sont reliés.
        </p>
      ) : (
        <section aria-labelledby="holdings-title" className="space-y-1">
          <h3 id="holdings-title" className="text-sm font-semibold">
            Avoirs après l’import
          </h3>
          {holdings.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun avoir.</p>
          ) : (
            <ul className="space-y-1" aria-label="Avoirs après l’import">
              {holdings.map((holding) => (
                <HoldingLine
                  key={holding.assetId ?? holding.symbol}
                  holding={holding}
                />
              ))}
            </ul>
          )}
          <p className="text-muted-foreground text-xs">
            Les euros restés sur la plateforme ne sont pas comptés. Vos avoirs
            saisis à la main ne changent pas.
          </p>
        </section>
      )}

      {detail.rows.length > 0 && <ExportLines rows={detail.rows} />}
    </div>
  )
}

/** Every line of the file, folded: what it is, when, how much. */
export function ExportLines({ rows }: { rows: CryptoImportDto['rows'] }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">
        Lignes du fichier ({rows.length.toLocaleString('fr-FR')})
      </summary>
      <ul className="space-y-1">
        {rows.slice(0, SHOWN_ROWS).map((row) => (
          <li
            key={row.index}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5"
          >
            <div className="min-w-[7rem] flex-1">
              <div>
                {row.known ? MOVEMENT_KIND_LABELS[row.kind] : row.operation}
                {row.status === 'duplicate' && (
                  <span className="text-muted-foreground">
                    {' '}
                    · déjà importée
                  </span>
                )}
              </div>
              <div className="text-muted-foreground text-xs">
                {formatInstant(row.occurredAt)}
              </div>
            </div>
            <div className="ml-auto whitespace-nowrap tabular-nums">
              {formatQuantity(row.quantity)} {row.asset}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > SHOWN_ROWS && (
        <p className="text-muted-foreground py-1 text-xs">
          {SHOWN_ROWS} premières lignes affichées.
        </p>
      )}
    </details>
  )
}
