import { formatWholeEuros } from '@capi/shared/money'
import {
  placeSquares,
  sharePercent,
  SQUARE_NAME_ONLY,
  SQUARE_NO_TEXT,
  SQUARES_RATIO,
  worthSquares,
} from '@capi/shared/net-worth'
import type { HistoryMonth, WorthSquare } from '@capi/shared/net-worth'
import { squareShades } from '@capi/shared/tones'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
import { T } from '#/ui/T'

const squareColor = (
  key: WorthSquare['key'],
  shade: number,
  theme: Theme,
): string =>
  key === 'others'
    ? colors[theme.dark ? 'dark' : 'light'].chartOther
    : mix(theme[ACCOUNT_ICONS[key].tone], '#000000', shade)

/**
 * What the net worth is made of at the month end shown (the owner's
 * « H · Les carrés », #1095): one square per account type, as large as its
 * share, in a shade of its type's colour (#1723), its name and share written in it; six at
 * most, the smallest folded into « Autres ». VoiceOver gets the list.
 */
export function WorthSquares({ month }: { month: HistoryMonth }) {
  const theme = useTheme()
  const squares = worthSquares(month)
  const total = squares.reduce((sum, square) => sum + square.cents, 0)
  if (total <= 0) return null
  const shades = squareShades(squares)
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Répartition : ${squares
        .map(
          (square) =>
            `${square.label} ${formatWholeEuros(square.cents)}, ${sharePercent(square.cents / total)}`,
        )
        .join(' ; ')}`}
      style={{ width: '100%', aspectRatio: SQUARES_RATIO }}
    >
      {placeSquares(squares).map((square, at) => {
        const area = (square.w * square.h) / 10_000
        return (
          <View
            key={square.key}
            style={{
              position: 'absolute',
              left: `${square.x}%`,
              top: `${square.y}%`,
              width: `${square.w}%`,
              height: `${square.h}%`,
              padding: 2,
            }}
          >
            <View
              style={{
                flex: 1,
                overflow: 'hidden',
                borderRadius: 14,
                paddingHorizontal: 8,
                paddingVertical: 7,
                backgroundColor: squareColor(square.key, shades[at], theme),
                boxShadow: 'inset 0 -4px 0 #0000001f',
              }}
            >
              {area >= SQUARE_NO_TEXT && (
                <T
                  size={12.5}
                  weight={600}
                  color="#ffffff"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  allowFontScaling={false}
                >
                  {square.label}
                </T>
              )}
              {area >= SQUARE_NAME_ONLY && (
                <T
                  size={18}
                  weight={700}
                  tabular
                  color="#ffffff"
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {sharePercent(square.cents / total)}
                </T>
              )}
            </View>
          </View>
        )
      })}
    </View>
  )
}
