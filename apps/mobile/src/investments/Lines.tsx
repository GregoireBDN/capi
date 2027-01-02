import { formatSignedRate, signedCents } from '@capi/shared/accounts'
import { formatPrice, formatQuantity } from '@capi/shared/crypto-format'
import { heldText } from '@capi/shared/holding'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  lineRate,
  lineShare,
  linesStatus,
  shortName,
} from '@capi/shared/positions'
import { TRADE_WORDS } from '@capi/shared/trades'
import {
  Banknote,
  ListPlus,
  Minus,
  Pencil,
  Plus,
  Tag,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
import { Fact, gainColor, Words } from '#/crypto/AssetCard'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { AddPill } from '#/ui/AddPill'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { openCash, openLine } from './open'
import { TitleBadge } from './TitleBadge'

/** More figures once unfolded (#413), then the keys that change it. */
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
        label="Prix d’un titre"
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
        label="Payé par titre"
        value={line.unitCostEur ? formatPrice(line.unitCostEur) : '—'}
      />
      <Fact label="Part" value={share ?? '—'} />
      <Fact label="Quantité" value={formatQuantity(line.quantity)} />
      {line.priceOlderThanStatement && (
        <Words>{`Prix plus ancien que le relevé du ${formatShortDay(asOf, year)}`}</Words>
      )}
      {writable && (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              grow
              icon={Plus}
              label={TRADE_WORDS.buy.name}
              onPress={() => openLine(accountId, line.isin, 'buy')}
            />
            <Button
              grow
              kind="quiet"
              icon={Minus}
              label={TRADE_WORDS.sell.name}
              onPress={() => openLine(accountId, line.isin, 'sell')}
            />
          </View>
          <Button
            kind="quiet"
            icon={Pencil}
            label="Modifier"
            onPress={() => openLine(accountId, line.isin)}
          />
          <Button
            kind="quiet"
            icon={Tag}
            label={line.priceEur ? 'Nouveau prix' : 'Taper son prix'}
            onPress={() => openLine(accountId, line.isin, 'price')}
          />
        </View>
      )}
    </View>
  )
}

/**
 * One title, as in a broker's own list (#1955, after the owner's
 * « pas très pro »): its logo, how many at what price, its value and what it
 * gained; a tap unfolds the rest.
 */
function LineRow({
  accountId,
  line,
  data,
  writable,
}: {
  accountId: string
  line: PositionLineDto
  data: PositionsDto
  writable: boolean
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const rate = lineRate(line)
  const total = data.totals.pricedValueCents
  const share =
    line.valueCents !== null ? lineShare(line.valueCents, total) : null
  return (
    <View>
      <Row
        leading={<TitleBadge title={line} />}
        title={shortName(line.name)}
        subtitle={heldText(line.quantity, line.priceEur)}
        amount={
          line.valueCents === null
            ? 'Sans prix'
            : formatWholeEuros(line.valueCents)
        }
        note={
          rate !== null && (
            <T
              size={16.5}
              tabular
              numberOfLines={1}
              color={gainColor(line.gainCents ?? 0, theme)}
            >
              {formatSignedRate(rate)}
            </T>
          )
        }
        open={open}
        picks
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
 * « Titres » (#413, a compte-titres alike, #414; as a broker's
 * list, #1955): one row per title, largest first, the cash last. A row
 * has its logo, how many at what price, its value in whole euros and what it
 * gained; it unfolds its figures and the keys that change it. « Liquidités »
 * opens its amount.
 */
export function Lines({
  accountId,
  data,
  writable,
}: {
  accountId: string
  data: PositionsDto
  writable: boolean
}) {
  const theme = useTheme()
  const empty = data.lines.length === 0 && data.cashCents === 0
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        note={linesStatus(data)}
        end={
          writable &&
          !empty && (
            <AddPill
              label="Ajouter un titre"
              onPress={() => openLine(accountId)}
            />
          )
        }
      >
        Titres
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {empty ? (
          <EmptyState inline icon={ListPlus} title="Pas encore de titre">
            {writable && (
              <Button
                icon={ListPlus}
                label="Ajouter un titre"
                onPress={() => openLine(accountId)}
              />
            )}
          </EmptyState>
        ) : (
          <>
            {data.lines.map((line) => (
              <LineRow
                key={line.isin}
                accountId={accountId}
                line={line}
                data={data}
                writable={writable}
              />
            ))}
            <Row
              leading={
                <Disc
                  icon={Banknote}
                  color={theme.muted}
                  size={44}
                  style={{ borderRadius: 12 }}
                />
              }
              title="Liquidités"
              subtitle="Pas encore placé"
              amount={formatWholeEuros(data.cashCents)}
              picks
              onPress={writable ? () => openCash(accountId) : undefined}
            />
          </>
        )}
      </Card>
    </View>
  )
}
