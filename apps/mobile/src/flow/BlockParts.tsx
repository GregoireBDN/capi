import { flowShare, partName, sortedParts } from '@capi/shared/money-flow'
import { formatWholeEuros } from '@capi/shared/money'
import { CircleHelp } from 'lucide-react-native'
import { View } from 'react-native'
import type { MoneyFlowBlockDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { MeterBackdrop } from '#/ui/Meter'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BLOCK_LOOKS } from './looks'

const HEIGHT = 56

/**
 * A block's categories, the biggest first, each row filled with its
 * category's colour as far as its share of the biggest (the owner's « B ·
 * Rangées vives », 2026-12-18).
 */
export function BlockParts({ block }: { block: MoneyFlowBlockDto }) {
  const theme = useTheme()
  const { parts, biggest } = sortedParts(block.parts)
  return (
    <View style={{ gap: 8 }}>
      {parts.map((part) => {
        const color = part.color ?? theme[BLOCK_LOOKS[block.key].tone]
        const name = partName(part)
        const amount = formatWholeEuros(part.amountCents)
        const share = flowShare(part.amountCents, block.amountCents)
        return (
          <View
            key={part.key}
            style={{
              minHeight: HEIGHT,
              borderRadius: HEIGHT / 2,
              paddingLeft: 10,
              paddingRight: 16,
              gap: 10,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <MeterBackdrop
              radius={HEIGHT / 2}
              value={part.amountCents}
              max={biggest}
              color={color}
              label={name}
              valueText={share ? `${amount}, ${share}` : amount}
            />
            <Disc
              icon={part.icon ? categoryIcon(part.icon) : CircleHelp}
              color={color}
              base={theme.card}
              style={{ backgroundColor: theme.card }}
            />
            <T
              weight={600}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ flex: 1 }}
            >
              {name}
            </T>
            <T
              weight={700}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ flexShrink: 0 }}
            >
              {amount}
            </T>
          </View>
        )
      })}
    </View>
  )
}
