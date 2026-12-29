import { View } from 'react-native'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { BigFigure, FigurePill } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { ChequePaper } from '#/ui/ChequePaper'
import { T } from '#/ui/T'
import { Shown } from './Frame'

const PALETTE: { title: string; tones: Tone[] }[] = [
  {
    title: 'Surfaces',
    tones: ['background', 'card', 'panel', 'panelCard', 'track', 'primary'],
  },
  {
    title: 'Sens',
    tones: ['income', 'expense', 'savings', 'over', 'good', 'destructive'],
  },
  {
    title: 'Séries',
    tones: [
      'chart1',
      'chart2',
      'chart3',
      'chart4',
      'chart5',
      'chart6',
      'chart7',
      'chart8',
    ],
  },
]

export function Colours() {
  const theme = useTheme()
  return PALETTE.map(({ title, tones }) => (
    <Shown key={title} title={title}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
        {tones.map((tone) => (
          <View
            key={tone}
            style={{ width: '25%', alignItems: 'center', gap: 6 }}
          >
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: theme[tone],
                boxShadow: theme.shadow,
              }}
            />
            <T size={13} color={theme.muted} numberOfLines={1}>
              {tone}
            </T>
          </View>
        ))}
      </View>
    </Shown>
  ))
}

const line = {
  flexDirection: 'row' as const,
  justifyContent: 'space-between' as const,
  gap: 12,
}

export function Amounts() {
  const theme = useTheme()
  return (
    <>
      <Shown title="Grand chiffre">
        <BigFigure
          label="Reste à dépenser"
          value={formatWholeEuros(124_860)}
          pill={<FigurePill fill={0.42}>au 13 déc. · mois en cours</FigurePill>}
        />
        <BigFigure
          label="Patrimoine"
          value={formatWholeEuros(1_234_567_800)}
          onOpen={() => undefined}
        />
        <Card style={{ padding: 16 }}>
          <BigFigure
            size="card"
            label="Épargné"
            tone="good"
            value={`+${formatWholeEuros(42_000)}`}
          />
        </Card>
      </Shown>
      <Shown title="Papier de chèque">
        <View style={{ overflow: 'hidden', borderRadius: 22, padding: 16 }}>
          <ChequePaper color={theme.primary} />
          <T size={13} color="#ffffffcc">
            Payez contre ce chèque
          </T>
          <T size={46} weight="figure" color="#ffffff">
            {formatWholeEuros(298_500)}
          </T>
        </View>
      </Shown>
      <Shown title="Montants">
        <Card style={{ padding: 18, gap: 12 }}>
          <View style={line}>
            <T>Reçu</T>
            <Amount cents={210_000} />
          </View>
          <View style={line}>
            <T>Dépensé</T>
            <Amount cents={-1_250} />
          </View>
          <View style={line}>
            <T>Virement</T>
            <Amount cents={-50_000} tone="muted" />
          </View>
          <View style={line}>
            <T>Estimé</T>
            <Amount cents={4_200} sign="none" whole approximate />
          </View>
        </Card>
      </Shown>
      <HiddenAmounts />
    </>
  )
}

/** « Mode discret »: grand, in a row, on blue, and never green. */
function HiddenAmounts() {
  const theme = useTheme()
  return (
    <Shown title="Montants cachés">
      <BigFigure label="Patrimoine" value={HIDDEN_AMOUNT} />
      <Card style={{ padding: 18, gap: 12 }}>
        <View style={line}>
          <T>Reçu</T>
          <T color={theme.good}>{HIDDEN_AMOUNT}</T>
        </View>
        <View style={line}>
          <T>Virement</T>
          <T color={theme.muted}>{HIDDEN_AMOUNT}</T>
        </View>
      </Card>
      <View
        style={{
          padding: 16,
          borderRadius: 27,
          backgroundColor: theme.primary,
        }}
      >
        <T weight={600} color={theme.onPrimary}>
          {HIDDEN_AMOUNT}
        </T>
      </View>
    </Shown>
  )
}
