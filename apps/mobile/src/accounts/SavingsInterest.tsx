import { formatSignedWholeEuros } from '@capi/shared/money'
import {
  currentRate,
  formatRate,
  interestBar,
} from '@capi/shared/savings-interest'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Percent, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { FigureBar } from '#/amount/FigureBar'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { PalePill } from '#/ui/PalePill'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openRate } from './open'
import { interestQuery } from './queries'

/**
 * « Intérêts » of a savings account (#2001, the owner's « Une barre »,
 * 2027-01-02): what the bank pays on 31 December as the figure, then a bar
 * of what is earned already and what is still to come. The rate is the
 * title's key; without one, the only row asks for it. Nothing on another
 * kind of account, nor on an archived one. The web's `SavingsInterest`.
 */
export function SavingsInterest({
  account,
  writable,
  today,
}: {
  account: AccountDto
  writable: boolean
  today: string
}) {
  const theme = useTheme()
  const shown =
    account.type === 'savings' && writable && account.balanceCents !== null
  const { data } = useQuery({ ...interestQuery(account.id), enabled: shown })
  if (!shown || !data) return null
  const edit = () => openRate(account.id)
  const rated = data.rates.length > 0
  const rate = rated ? formatRate(currentRate(data.rates, today).bps) : ''
  const total = formatSignedWholeEuros(data.totalCents)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          rated && (
            <PalePill
              full
              icon={Pencil}
              word={rate}
              label={`Changer le taux, ${rate}`}
              onPress={edit}
            />
          )
        }
      >
        Intérêts
      </SectionTitle>
      {rated ? (
        <Card style={{ padding: 18, gap: 12 }}>
          <View
            accessible
            accessibilityLabel={`${total} le 31 décembre`}
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              columnGap: 12,
            }}
          >
            <T
              size={44}
              weight="figure"
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {total}
            </T>
            <T size={15.5} color={theme.muted}>
              le 31 décembre
            </T>
          </View>
          <FigureBar
            bar={interestBar(data)}
            color={theme.primary}
            label="Intérêts de l’année"
          />
        </Card>
      ) : (
        <Row
          card
          picks
          leading={<Disc icon={Percent} color={theme.primary} />}
          title="Ajouter le taux"
          trailing={<Plus size={22} color={theme.primary} />}
          onPress={edit}
        />
      )}
    </View>
  )
}
