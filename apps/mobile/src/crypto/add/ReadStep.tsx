import type { CryptoCoin } from '@capi/shared/crypto-add'
import { formatQuantity } from '@capi/shared/crypto-format'
import {
  formatInstant,
  MOVEMENT_KIND_LABELS,
  readCoins,
  readQuantityText,
  readSummary,
  readWarnings,
} from '@capi/shared/crypto-imports'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { ChevronDown, ChevronUp, CircleAlert } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { CryptoImportDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { HoldingsList } from '#/steps/HoldingsList'
import { Failure } from '#/steps/parts'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { CoinCard } from './CoinCard'
import { coinRow } from './CoinsStep'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'
import { useCoinSearch } from './use-coins'

/** Lines of the file listed, at most. */
const SHOWN_ROWS = 100

/**
 * « Capi a lu » (#1954): what the file adds up to, before anything is
 * written: the coins, how many operations and since when, what is missing,
 * and the coins it could not name.
 */
export function ReadStep({
  place,
  detail,
  choices,
  onAsk,
  busy,
  failure,
  onDone,
  onBack,
}: {
  place: CryptoPlace | null
  detail: CryptoImportDto
  /** The coins chosen for the names nobody knows, by name. */
  choices: Record<string, CryptoCoin>
  /** « Choisir » beside a name. */
  onAsk: (ticker: string) => void
  busy: boolean
  failure: string | null
  onDone: () => void
  onBack: () => void
}) {
  const coins = readCoins(detail.holdings)
  return (
    <AddPage
      title="Capi a lu"
      note={readSummary(detail)}
      mark={place && <PlaceMark place={place} />}
      onBack={onBack}
      next={{
        label: detail.counts.new === 0 ? 'Continuer' : 'Ajouter',
        busy,
        onPress: onDone,
      }}
    >
      {coins.length > 0 && (
        <CoinCard
          coins={coins.map((coin) => ({
            id: coin.assetId ?? coin.symbol,
            symbol: coin.symbol,
            name: coin.name ?? coin.symbol,
            detail: readQuantityText(coin),
          }))}
        />
      )}
      {detail.unmappedTickers.length > 0 && (
        <Card style={{ paddingVertical: 10, paddingHorizontal: 16 }}>
          <T weight={600} accessibilityRole="header">
            C’est quoi ?
          </T>
          {detail.unmappedTickers.map((ticker) => (
            <UnknownName
              key={ticker}
              ticker={ticker}
              choice={choices[ticker]}
              onAsk={() => onAsk(ticker)}
            />
          ))}
        </Card>
      )}
      <Warnings texts={readWarnings(detail)} />
      {detail.rows.length > 0 && <FileLines rows={detail.rows} />}
      <Failure>{failure}</Failure>
    </AddPage>
  )
}

/** A name of the file Capi does not know, and the coin chosen for it. */
function UnknownName({
  ticker,
  choice,
  onAsk,
}: {
  ticker: string
  choice: CryptoCoin | undefined
  onAsk: () => void
}) {
  const theme = useTheme()
  const word = choice ? 'Changer' : 'Choisir'
  return (
    <View
      style={{
        minHeight: 56,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flex: 1 }}>
        <T weight={600}>{ticker}</T>
        <T size={15} color={theme.muted} numberOfLines={1}>
          {choice ? choice.name : 'Capi ne la connaît pas'}
        </T>
      </View>
      <Press
        accessibilityLabel={`${word}, ${ticker}`}
        onPress={() => {
          haptic.open()
          onAsk()
        }}
        style={{
          height: 44,
          borderRadius: 22,
          paddingHorizontal: 16,
          justifyContent: 'center',
          backgroundColor: pale(theme.primary, theme.card, theme),
        }}
      >
        <T size={17} weight={600} color={theme.primary}>
          {word}
        </T>
      </Press>
    </View>
  )
}

/** Which coin a name of the file is, searched. */
export function NameStep({
  ticker,
  onCoin,
  onBack,
}: {
  ticker: string
  onCoin: (coin: CryptoCoin) => void
  onBack: () => void
}) {
  const { coins, search } = useCoinSearch('Chercher une crypto', onCoin)
  return (
    <AddPage title={`C’est quoi, ${ticker} ?`} onBack={onBack}>
      <HoldingsList
        held={[]}
        onOpen={() => undefined}
        search={{ ...search, found: coins.map(coinRow) }}
      />
    </AddPage>
  )
}

/** What the file leaves to know, one short line each. */
function Warnings({ texts }: { texts: readonly string[] }) {
  const theme = useTheme()
  if (texts.length === 0) return null
  return (
    <Card style={{ padding: 16, gap: 10 }}>
      {texts.map((text) => (
        <View key={text} style={{ flexDirection: 'row', gap: 10 }}>
          <CircleAlert size={18} color={theme.amber} style={{ marginTop: 2 }} />
          <T size={16} style={{ flex: 1 }}>
            {text}
          </T>
        </View>
      ))}
    </Card>
  )
}

/** Every line of the file, folded: what it is, when, how much. */
function FileLines({ rows }: { rows: CryptoImportDto['rows'] }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const Fold = open ? ChevronUp : ChevronDown
  return (
    <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
      <Press
        accessibilityLabel={`Lignes du fichier, ${rows.length}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <T size={17} weight={500}>
          {`Lignes du fichier (${rows.length.toLocaleString('fr-FR')})`}
        </T>
        <Fold size={18} color={theme.muted} />
      </Press>
      {open &&
        rows
          .slice(0, SHOWN_ROWS)
          .map((row) => <FileLine key={row.index} row={row} />)}
      {open && rows.length > SHOWN_ROWS && (
        <T size={15} color={theme.muted} style={{ paddingVertical: 8 }}>
          {`${SHOWN_ROWS} premières lignes affichées.`}
        </T>
      )}
    </Card>
  )
}

function FileLine({ row }: { row: CryptoImportDto['rows'][number] }) {
  const theme = useTheme()
  const words = row.known ? MOVEMENT_KIND_LABELS[row.kind] : row.operation
  return (
    <View
      accessible
      style={{
        gap: 12,
        paddingVertical: 7,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flex: 1 }}>
        <T size={17}>{words}</T>
        <T size={15} color={theme.muted} tabular>
          {formatInstant(row.occurredAt)}
          {row.status === 'duplicate' && ', déjà là'}
        </T>
      </View>
      <T size={17} tabular>
        {`${formatQuantity(row.quantity)} ${row.asset}`}
      </T>
    </View>
  )
}
