import { monthWord } from '@capi/shared/calendar'
import type { CsvRows } from '@capi/shared/csv-rows'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { T, TIGHT_TEXT } from '#/ui/T'

/** An export's operations, on a sheet that goes on under the edge. */
export function CsvSheet({
  width,
  height,
  csv,
}: {
  width: number
  height: number
  csv?: CsvRows
}) {
  const theme = useTheme()
  let content: ReactNode = <ActivityIndicator color={theme.primary} />
  if (csv) {
    const word = csv.rows.length > 0 ? 'opération' : 'ligne'
    content = (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 9 }}>
          <T size={42} weight="figure" maxFontSizeMultiplier={TIGHT_TEXT}>
            {String(csv.count)}
          </T>
          <T color={theme.muted} style={{ flex: 1 }} numberOfLines={1}>
            {csv.count > 1 ? `${word}s` : word}
          </T>
          {csv.month && (
            <T size={16} color={theme.muted}>
              {capital(monthWord(csv.month))}
            </T>
          )}
        </View>
        {csv.rows.map(({ date, label, cents }, at) => (
          <View
            key={at}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}
          >
            <T
              size={16}
              tabular
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ width: 22, textAlign: 'right' }}
            >
              {String(Number(date.slice(8)))}
            </T>
            <T
              size={16}
              weight={500}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ flex: 1 }}
            >
              {label}
            </T>
            <Amount cents={cents} size={16} />
          </View>
        ))}
      </>
    )
  }
  return (
    <View
      style={{
        width,
        height,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 18,
        paddingTop: 14,
        gap: 12,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      {content}
    </View>
  )
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
