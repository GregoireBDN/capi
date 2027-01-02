import { formatSignedRate } from '@capi/shared/accounts'
import { heldText } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import { lineRate, linesStatus, shortName } from '@capi/shared/positions'
import { Banknote, ListPlus } from 'lucide-react-native'
import { View } from 'react-native'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
import { gainColor } from '#/crypto/AssetCard'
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

/**
 * One title, as in a broker's own list (#1955, after the owner's
 * « pas très pro »): its logo, how many at what price, its value and what it
 * gained; a tap opens its panel.
 */
function LineRow({
  accountId,
  line,
}: {
  accountId: string
  line: PositionLineDto
}) {
  const theme = useTheme()
  const rate = lineRate(line)
  return (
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
      picks
      onPress={() => openLine(accountId, line.isin)}
    />
  )
}

/**
 * « Titres » (#413, a compte-titres alike, #414; as a broker's
 * list, #1955): one row per title, largest first, the cash last. A row
 * has its logo, how many at what price, its value in whole euros and what it
 * gained; it opens its panel (`TitlePanel`), « Liquidités » its amount.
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
              <LineRow key={line.isin} accountId={accountId} line={line} />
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
