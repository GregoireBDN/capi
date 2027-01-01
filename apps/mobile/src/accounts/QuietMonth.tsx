import { quietMonth } from '@capi/shared/account-page'
import { SLEEPING_PIG } from '@capi/shared/sleeping-pig'
import type { PigTone } from '@capi/shared/sleeping-pig'
import { View } from 'react-native'
import { Path, Svg } from 'react-native-svg'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/** The sleeping piggy bank, a drawing: the words beside it say it all. */
function SleepingPig({ size }: { size: number }) {
  const theme = useTheme()
  const { width, height, shapes } = SLEEPING_PIG
  // The firm blue goes lighter in dark, as on the web.
  const tones: Record<PigTone, string> = {
    body: theme.primary,
    firm: mix(theme.primary, theme.foreground, 0.6),
    pale: mix(theme.primary, theme.card, 0.25),
    floor: mix(theme.primary, theme.card, 0.14),
    ink: theme.onPrimary,
  }
  return (
    <Svg
      width={size}
      height={(size * height) / width}
      viewBox={`0 0 ${width} ${height}`}
    >
      {shapes.map(({ d, line, tone, opacity }) => (
        <Path
          key={d}
          d={d}
          fill={line ? 'none' : tones[tone]}
          stroke={line ? tones[tone] : undefined}
          strokeWidth={line}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={opacity}
        />
      ))}
    </Svg>
  )
}

/** A month without any operation, « Décembre au calme » (#1903). */
export function QuietMonth({ month }: { month: string }) {
  const theme = useTheme()
  const title = quietMonth(month)
  return (
    <Card>
      <View
        accessible
        accessibilityLabel={`${title}, aucune opération`}
        style={{
          gap: 16,
          padding: 18,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <SleepingPig size={128} />
        <View style={{ flex: 1, gap: 3 }}>
          <T size={20} weight={600}>
            {title}
          </T>
          <T size={17} color={theme.muted}>
            Aucune opération
          </T>
        </View>
      </View>
    </Card>
  )
}
