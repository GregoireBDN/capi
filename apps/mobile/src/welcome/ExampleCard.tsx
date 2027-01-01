import { formatWholeEuros } from '@capi/shared/money'
import { EXAMPLE_PEEK } from '@capi/shared/welcome-deck'
import { ArrowRight, House, ShoppingCart, Smile } from 'lucide-react-native'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'

const ICONS = { home: House, cart: ShoppingCart, fun: Smile }

/** A month in Capi, as the phone of the card shows it. */
function PeekScreen() {
  const theme = useTheme()
  const { label, cents, rows } = EXAMPLE_PEEK
  const shown = rows.reduce((sum, row) => sum + row.cents, 0)
  const parts = [
    ...rows.map((row) => ({
      key: row.label,
      value: row.cents,
      color: theme[row.tone],
    })),
    {
      key: 'rest',
      value: cents - shown,
      color: theme.primary,
      fill: 'pale' as const,
    },
  ]
  return (
    <>
      <T size={13} color={theme.muted} maxFontSizeMultiplier={1}>
        {label}
      </T>
      <T size={44} weight="figure" maxFontSizeMultiplier={1}>
        {formatWholeEuros(cents)}
      </T>
      <SplitBar parts={parts} />
      <View style={{ marginTop: 6 }}>
        {rows.map((row) => (
          <View
            key={row.label}
            style={{
              minHeight: 42,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <Disc icon={ICONS[row.icon]} color={theme[row.tone]} size={30} />
            <T
              size={14}
              weight={600}
              maxFontSizeMultiplier={1}
              style={{ flex: 1 }}
            >
              {row.label}
            </T>
            <T size={14} weight={600} tabular maxFontSizeMultiplier={1}>
              {formatWholeEuros(row.cents)}
            </T>
          </View>
        ))}
      </View>
    </>
  )
}

/**
 * « Voir un exemple » (#1538), up front (#1910, the owner's « Un téléphone
 * penché », 2027-01-01): a white card over the three ways, all of it the
 * key, and a phone leaning in it with a month in Capi. Opens the example:
 * Capi full of made-up figures, apart from the user's own.
 */
export function ExampleCard({
  opening,
  onPress,
}: {
  opening: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const window = useWindowDimensions()
  const narrow = window.width < 380
  return (
    <Press
      sink={0.98}
      disabled={opening}
      accessibilityLabel="Voir un exemple"
      accessibilityState={{ busy: opening }}
      onPress={() => {
        haptic.open()
        onPress()
      }}
      style={{
        height: Math.min(Math.max(window.height * 0.25, 170), 220),
        borderRadius: 30,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flex: 1, borderRadius: 30, overflow: 'hidden' }}
      >
        <View
          style={{
            position: 'absolute',
            top: 26,
            left: narrow ? '60%' : '56%',
            width: 248,
            height: 400,
            paddingTop: 20,
            paddingHorizontal: 14,
            borderRadius: 34,
            borderWidth: 7,
            borderColor: '#14161c',
            backgroundColor: theme.background,
            transform: [{ rotate: '9deg' }],
          }}
        >
          <PeekScreen />
        </View>
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'flex-start',
            gap: 16,
            paddingLeft: narrow ? 16 : 20,
          }}
        >
          <T
            size={narrow ? 20 : 24}
            weight={600}
            maxFontSizeMultiplier={1}
            style={{
              width: '48%',
              lineHeight: narrow ? 22 : 26,
              letterSpacing: -0.5,
            }}
          >
            Regarde ce que ça donne
          </T>
          <View
            style={{
              height: 46,
              borderRadius: 23,
              paddingHorizontal: narrow ? 12 : 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: theme.primary,
            }}
          >
            <T
              size={narrow ? 15 : 16}
              weight={600}
              color={theme.onPrimary}
              maxFontSizeMultiplier={1}
            >
              Voir un exemple
            </T>
            {opening ? (
              <ActivityIndicator size="small" color={theme.onPrimary} />
            ) : (
              <ArrowRight size={18} color={theme.onPrimary} />
            )}
          </View>
        </View>
      </View>
    </Press>
  )
}
