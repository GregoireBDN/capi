import { ChevronRight, Plus } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import {
  lineColorIndex,
  linePaidRatio,
  linesByAmount,
} from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import type { EnvelopeEstimateDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Hatch } from '#/ui/Hatch'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 64
const DISC = 36

/** A line's colour, in its order (#940): the web's, from the charts. */
export function lineColor(index: number, theme: Theme): string {
  const colors = [
    theme.chart1,
    theme.chart7,
    theme.chart4,
    theme.chart2,
    theme.chart3,
    theme.chart6,
    theme.chart5,
    theme.chartOther,
  ]
  return colors[lineColorIndex(index)]
}

/**
 * « Estimation » (the owner's « B · Cartes teintées », after #940): each
 * line its own white card, largest first, tinted from the left as far as
 * what is already paid for it; the margin hatched last, then « Une ligne ».
 * A card opens its panel.
 */
export function Estimate({
  estimate,
  onLine,
  onMargin,
}: {
  estimate: EnvelopeEstimateDto
  /** A line's panel by its stored index; null = a new line. */
  onLine: (index: number | null) => void
  onMargin: () => void
}) {
  const theme = useTheme()
  const percent = (estimate.marginBp ?? 0) / 100
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Estimation</SectionTitle>
      {linesByAmount(estimate).map(({ line, index }) => {
        const color = lineColor(index, theme)
        const paid =
          line.paidCents > 0
            ? `, ${formatWholeEuros(line.paidCents)} payés`
            : ''
        return (
          <LineCard
            key={line.id}
            label={`${line.label}, ${formatWholeEuros(line.amountCents)}${paid}, ouvrir`}
            fill={{ ratio: linePaidRatio(line), color }}
            disc={
              <Disc icon={categoryIcon(line.icon ?? 'tag')} color={color} />
            }
            name={line.label}
            cents={line.amountCents}
            onPress={() => onLine(index)}
          />
        )
      })}
      <LineCard
        label={`Marge, ${formatWholeEuros(estimate.marginCents)}, modifier`}
        disc={
          <View
            style={{
              width: DISC,
              height: DISC,
              borderRadius: DISC / 2,
              overflow: 'hidden',
              backgroundColor: theme.control,
            }}
          >
            <Hatch color={theme.muted} height={DISC} />
          </View>
        }
        name={percent > 0 ? `Marge ${percent} %` : 'Marge'}
        muted
        cents={estimate.marginCents}
        onPress={onMargin}
      />
      <Press
        sink={0.98}
        accessibilityLabel="Ajouter une ligne"
        onPress={() => {
          haptic.open()
          onLine(null)
        }}
        style={{
          minHeight: 52,
          gap: 13,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={Plus} color={theme.primary} />
        <T size={18} weight={600} color={theme.primary}>
          Une ligne
        </T>
      </Press>
    </View>
  )
}

/** A line as a white card, tinted flat from the left as far as what is paid. */
function LineCard({
  label,
  fill,
  disc,
  name,
  muted = false,
  cents,
  onPress,
}: {
  label: string
  fill?: { ratio: number; color: string }
  disc: ReactNode
  name: string
  muted?: boolean
  cents: number
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ borderRadius: 30, overflow: 'hidden' }}>
      {fill && fill.ratio > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${fill.ratio * 100}%`,
            backgroundColor: mix(fill.color, theme.card, 0.2),
          }}
        />
      )}
      <Press
        sink={0.98}
        accessibilityLabel={label}
        onPress={() => {
          haptic.open()
          onPress()
        }}
        style={{
          minHeight: HEIGHT,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {disc}
        <T
          size={18}
          weight={muted ? 400 : 600}
          color={muted ? theme.muted : undefined}
          numberOfLines={2}
          style={{ flex: 1 }}
        >
          {name}
        </T>
        <T
          size={19}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {formatWholeEuros(cents)}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}
