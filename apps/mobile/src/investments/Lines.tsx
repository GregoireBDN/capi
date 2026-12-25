import { formatSignedRate, signedCents } from '@capi/shared/accounts'
import { rowAmount } from '@capi/shared/crypto-account'
import { formatPrice, formatQuantity } from '@capi/shared/crypto-format'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  lineRate,
  lineShare,
  linesSplit,
  linesStatus,
  shortName,
  splitLabel,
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
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Legend } from '#/ui/Legend'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'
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

/** A small figure under a row's amount, in its colour. */
function Note({ color, children }: { color: string; children: string }) {
  return (
    <T size={15} color={color} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
      {children}
    </T>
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

/** One ETF on two lines; a tap unfolds its cost, result and price. */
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
  const rate = lineRate(line)
  const share =
    line.valueCents !== null
      ? lineShare(line.valueCents, data.totals.pricedValueCents)
      : null
  return (
    <View>
      <Row
        leading={<Ticker line={line} color={lineColor(index, theme)} />}
        title={shortName(line.name)}
        subtitle={`${formatQuantity(line.quantity)} parts`}
        amount={
          line.valueCents === null ? 'Sans cours' : rowAmount(line.valueCents)
        }
        note={
          rate !== null &&
          line.gainCents !== null && (
            <Note color={gainColor(line.gainCents, theme)}>
              {formatSignedRate(rate)}
            </Note>
          )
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

/** The value as one bar of its lines and its cash, with their names. */
function Split({ data }: { data: PositionsDto }) {
  const theme = useTheme()
  const parts = linesSplit(data)
  if (parts.length === 0) return null
  const total = data.totals.pricedValueCents
  const colorOf = (index: number | null) =>
    index === null ? theme.chartOther : lineColor(index, theme)
  return (
    <View style={{ gap: 10, paddingHorizontal: 14, paddingTop: 12 }}>
      <SplitBar
        label={splitLabel(parts, total)}
        parts={parts.map((part) => ({
          key: part.key,
          value: part.cents,
          color: colorOf(part.index),
        }))}
      />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Legend
          items={parts.map((part) => ({
            label: part.label,
            color: colorOf(part.index),
            amount: lineShare(part.cents, total),
          }))}
        />
      </View>
    </View>
  )
}

/** What the lines are worth, what they cost and the difference (#413). */
function Total({ totals }: { totals: PositionsDto['totals'] }) {
  const theme = useTheme()
  if (totals.costCents <= 0) return null
  return (
    <View
      accessible
      style={{ gap: 2, paddingHorizontal: 14, paddingVertical: 12 }}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <T weight={600} style={{ flex: 1 }}>
          Total
        </T>
        <T weight={600} tabular>
          {formatCents(totals.costCents + totals.gainCents)}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <T size={15} color={theme.muted} tabular style={{ flex: 1 }}>
          {`acheté ${formatWholeEuros(totals.costCents)}${
            totals.withoutCostCount > 0
              ? ` · hors ${totals.withoutCostCount} sans PRU`
              : ''
          }`}
        </T>
        <T size={15} tabular color={gainColor(totals.gainCents, theme)}>
          {`${totals.gainCents > 0 ? '+' : ''}${formatWholeEuros(totals.gainCents)}`}
        </T>
      </View>
    </View>
  )
}

/**
 * « Lignes » (#413, the owner's « A. Comme le Crypto »; a compte-titres
 * alike, #414): the split of the value, one row per ETF largest first, the
 * cash last, then what the lines cost. A row unfolds its figures and the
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
      <SectionTitle note={linesStatus(data)}>Lignes</SectionTitle>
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
            <Split data={data} />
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
              subtitle={
                total > 0 ? lineShare(data.cashCents, total) : undefined
              }
              amount={rowAmount(data.cashCents)}
              onPress={writable ? () => openCash(accountId) : undefined}
            />
            <Total totals={data.totals} />
          </>
        )}
      </Card>
    </View>
  )
}
