import { PLACE_NAMES } from '@capi/shared/document-filing'
import type { FilingPlace } from '@capi/shared/document-filing'
import { View } from 'react-native'
import { KIND_LOOK } from '#/documents/kinds'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** A place's icon and colour. */
export const PLACE_LOOK = {
  statement: KIND_LOOK.bank_statement,
  payslip: KIND_LOOK.payslip,
  receipt: KIND_LOOK.receipt,
  other: KIND_LOOK.other,
} satisfies Record<FilingPlace, unknown>

/** Where the document goes: a white tile each, the chosen one in blue. */
export function PlaceTiles({
  places,
  value,
  onChange,
}: {
  places: readonly FilingPlace[]
  value: FilingPlace | null
  onChange: (place: FilingPlace) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', gap: 8 }}
    >
      {places.map((place) => {
        const chosen = place === value
        const { icon, tone } = PLACE_LOOK[place]
        return (
          <Press
            key={place}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(place)
            }}
            style={{
              flex: 1,
              minHeight: 92,
              borderRadius: radii.card,
              paddingHorizontal: 2,
              paddingVertical: 11,
              gap: 7,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: chosen ? theme.primary : theme.card,
              boxShadow: theme.shadow,
            }}
          >
            {chosen ? (
              <Disc
                icon={icon}
                color={theme.primary}
                size={42}
                style={{ backgroundColor: theme.onPrimary }}
              />
            ) : (
              <Disc icon={icon} color={theme[tone]} size={42} />
            )}
            <T
              size={14.5}
              weight={600}
              color={chosen ? theme.onPrimary : undefined}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {PLACE_NAMES[place]}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
