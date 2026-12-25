import { formatWholeEuros } from '@capi/shared/money'
import { View } from 'react-native'
import type { PayslipYearDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48

/**
 * The year in one thick bar: net taxable written in its fill, the gross at
 * the end of the track, their names above.
 */
export function YearBar({ data }: { data: PayslipYearDto }) {
  const theme = useTheme()
  if (data.payslips.length === 0) return null
  const { grossCents, netTaxableCents } = data.totals
  const share = grossCents > 0 ? Math.min(netTaxableCents / grossCents, 1) : 0
  const figure = {
    size: 17,
    weight: 700,
    tabular: true,
    numberOfLines: 1,
    maxFontSizeMultiplier: TIGHT_TEXT,
  } as const
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${data.year} : net imposable ${formatWholeEuros(netTaxableCents)} sur ${formatWholeEuros(grossCents)} brut`}
      style={{ gap: 5 }}
    >
      <View
        style={{
          paddingHorizontal: 6,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <T size={15} color={theme.muted}>
          Net imposable
        </T>
        <T size={15} color={theme.muted}>
          Brut {data.year}
        </T>
      </View>
      <View
        style={{
          height: HEIGHT,
          borderRadius: HEIGHT / 3,
          overflow: 'hidden',
          flexDirection: 'row',
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <View
          style={{
            flexGrow: share,
            flexShrink: 0,
            flexBasis: 'auto',
            paddingHorizontal: 14,
            justifyContent: 'center',
            borderRadius: HEIGHT / 3,
            backgroundColor: theme.primary,
          }}
        >
          <T {...figure} color={theme.onPrimary}>
            {formatWholeEuros(netTaxableCents)}
          </T>
        </View>
        <View
          style={{
            flexGrow: 1 - share,
            flexShrink: 0,
            flexBasis: 'auto',
            paddingHorizontal: 14,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <T {...figure}>{formatWholeEuros(grossCents)}</T>
        </View>
      </View>
    </View>
  )
}
