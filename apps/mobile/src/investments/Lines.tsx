import { formatSignedRate, signedCents } from '@capi/shared/accounts'
import { formatPrice, formatQuantity } from '@capi/shared/crypto-format'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  lineRate,
  lineShare,
  linesStatus,
  shortName,
  tickerOf,
} from '@capi/shared/positions'
import { Banknote, ListPlus, Pencil, Tag } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
import { Fact, gainColor, Words } from '#/crypto/AssetCard'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { AddPill } from '#/ui/AddPill'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Meter } from '#/ui/Meter'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { openCash, openLine } from './open'

/** The colour of the n-th line (largest first), like a chart's series. */
export function lineColor(index: number, theme: Theme): string {
  const series = [
    theme.chart1,
    theme.chart2,
    theme.chart3,
    theme.chart4,
    theme.chart5,
    theme.chart6,
    theme.chart7,
    theme.chart8,
  ]
  return series[index % series.length]
}

/** The line's ticker on a pale disc of its colour. */
export function Ticker({
  line,
  color,
}: {
  line: Pick<PositionLineDto, 'ticker' | 'name'>
  color: string
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(color, theme.card, theme),
      }}
    >
      <T size={10.5} weight={700} color={color} allowFontScaling={false}>
        {tickerOf(line)}
      </T>
    </View>
  )
}

/** More figures once unfolded (#413), then the two keys that change it. */
function LineDetails({
  accountId,
  line,
  share,
  asOf,
  writable,
}: {
  accountId: string
  line: PositionLineDto
  share: string | null
  asOf: string
  writable: boolean
}) {
  const theme = useTheme()
  const year = asOf.slice(0, 4)
  const gain = line.gainCents
  const rate = lineRate(line)
  return (
    <View style={{ gap: 8, paddingHorizontal: 14, paddingBottom: 14 }}>
      <Words>{`ISIN ${line.isin}`}</Words>
      <Fact
        label="Investi"
        value={line.costCents === null ? '—' : formatCents(line.costCents)}
      />
      <Fact
        label="Résultat"
        value={gain === null ? '—' : signedCents(gain)}
        color={gain === null || gain === 0 ? undefined : gainColor(gain, theme)}
        note={
          rate !== null &&
          gain !== null && (
            <Words color={gainColor(gain, theme)}>
              {formatSignedRate(rate)}
            </Words>
          )
        }
      />
      <Fact
        label="Cours"
        value={line.priceEur ? formatPrice(line.priceEur) : '—'}
        note={
          <Words>
            {line.priceDay
              ? `${formatShortDay(line.priceDay, year)}${line.priceSource === 'manual' ? ' · manuel' : ''}`
              : 'à saisir'}
          </Words>
        }
      />
      <Fact
        label="PRU"
        value={line.unitCostEur ? formatPrice(line.unitCostEur) : '—'}
      />
      <Fact label="Part" value={share ?? '—'} />
      <Fact label="Quantité" value={formatQuantity(line.quantity)} />
      {line.priceOlderThanStatement && (
        <Words>{`Cours plus ancien que le relevé du ${formatShortDay(asOf, year)}.`}</Words>
      )}
      {writable && (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <Button
            kind="quiet"
            icon={Pencil}
            label="Modifier la ligne"
            onPress={() => openLine(accountId, line.isin)}
          />
          <Button
            kind="quiet"
            icon={Tag}
            label={line.priceEur ? 'Nouveau cours' : 'Saisir le cours'}
            onPress={() => openLine(accountId, line.isin, 'price')}
          />
        </View>
      )}
    </View>
  )
}

/** One ETF with its own bar; a tap unfolds its cost, result and price. */
function LineRow({
  accountId,
  line,
  index,
  data,
  writable,
}: {
  accountId: string
  line: PositionLineDto
  index: number
  data: PositionsDto
  writable: boolean
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const total = data.totals.pricedValueCents
  const share =
    line.valueCents !== null ? lineShare(line.valueCents, total) : null
  return (
    <View>
      <Row
        leading={<Ticker line={line} color={lineColor(index, theme)} />}
        title={shortName(line.name)}
        // A name, an amount, its own bar (#1340, the owner's « Nom,
        // montant, barre »): the share, the result and the parts unfold.
        meter={
          line.valueCents !== null && total > 0 ? (
            <Meter
              value={line.valueCents}
              max={total}
              color={lineColor(index, theme)}
            />
          ) : undefined
        }
        amount={
          line.valueCents === null
            ? 'Sans cours'
            : formatWholeEuros(line.valueCents)
        }
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && (
        <LineDetails
          accountId={accountId}
          line={line}
          share={share}
          asOf={data.asOf ?? ''}
          writable={writable}
        />
      )}
    </View>
  )
}

/**
 * « Lignes » (#413, the owner's « A. Comme le Crypto »; a compte-titres
 * alike, #414): one row per ETF largest first, each with its own bar as
 * long as its share (#1340, « Une barre par ligne »: no chart and no legend
 * on top), the cash last. A row is a name, an amount in whole euros and
 * its bar (« Nom, montant, barre »); everything else unfolds. A row unfolds its figures and the
 * keys that change it; « Liquidités » opens its amount.
 */
export function Lines({
  accountId,
  securities,
  data,
  writable,
}: {
  accountId: string
  /** A compte-titres, named so in the empty card; a PEA otherwise. */
  securities: boolean
  data: PositionsDto
  writable: boolean
}) {
  const theme = useTheme()
  const empty = data.lines.length === 0 && data.cashCents === 0
  const total = data.totals.pricedValueCents
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        note={linesStatus(data)}
        end={
          writable &&
          !empty && (
            <AddPill
              label="Ajouter une ligne"
              onPress={() => openLine(accountId)}
            />
          )
        }
      >
        Lignes
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {empty ? (
          <EmptyState
            inline
            icon={ListPlus}
            title={
              securities
                ? 'Ce que contient votre compte-titres'
                : 'Ce que contient votre PEA'
            }
          >
            {writable && (
              <Button
                icon={ListPlus}
                label="Ajouter une ligne"
                onPress={() => openLine(accountId)}
              />
            )}
          </EmptyState>
        ) : (
          <>
            {data.lines.map((line, index) => (
              <LineRow
                key={line.isin}
                accountId={accountId}
                line={line}
                index={index}
                data={data}
                writable={writable}
              />
            ))}
            <Row
              leading={<Disc icon={Banknote} color={theme.muted} />}
              title="Liquidités"
              meter={
                total > 0 ? (
                  <Meter
                    value={data.cashCents}
                    max={total}
                    color={theme.chartOther}
                  />
                ) : undefined
              }
              amount={formatWholeEuros(data.cashCents)}
              onPress={writable ? () => openCash(accountId) : undefined}
            />
          </>
        )}
      </Card>
    </View>
  )
}
