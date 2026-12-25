import { formatCents } from '@capi/shared/money'
import { Car, User } from 'lucide-react-native'
import { View } from 'react-native'
import type { CarDto } from '#/api/types.gen'
import { pale, useTheme } from '#/lib/theme'
import { shortCents } from '#/owed/format'
import { usePersonColor } from '#/owed/PersonDisc'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48

/**
 * The pot of a month cut in two (#963, the owner's « B · Cagnotte »): his
 * part in blue, the contact's in their colour, each amount on its side.
 */
export function PotBar({
  potCents,
  contactCents,
  contactName,
}: {
  potCents: number
  contactCents: number
  contactName: string
}) {
  const theme = useTheme()
  const tone = usePersonColor(contactName)
  const theirs = Math.max(0, Math.min(potCents, contactCents))
  const mine = potCents - theirs
  const part = {
    minWidth: 76,
    flexBasis: 0,
    paddingHorizontal: 15,
    gap: 7,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Vous ${formatCents(mine)}, ${contactName} ${formatCents(theirs)}`}
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        overflow: 'hidden',
        flexDirection: 'row',
        backgroundColor: theme.track,
      }}
    >
      {mine > 0 && (
        <View
          style={{ ...part, flexGrow: mine, backgroundColor: theme.primary }}
        >
          <User size={17} color={theme.onPrimary} />
          <T
            size={17}
            weight={600}
            tabular
            color={theme.onPrimary}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {shortCents(mine)}
          </T>
        </View>
      )}
      {theirs > 0 && (
        <View
          style={{
            ...part,
            flexGrow: theirs,
            justifyContent: 'flex-end',
            backgroundColor: tone,
          }}
        >
          <T
            size={17}
            weight={600}
            tabular
            color="#ffffff"
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {shortCents(theirs)}
          </T>
        </View>
      )}
    </View>
  )
}

/** A car's square: pale blue for the owner's, the contact's colour for theirs. */
export function CarBadge({
  car,
  contactName,
}: {
  car: Pick<CarDto, 'driver'> | undefined
  contactName: string
}) {
  const theme = useTheme()
  const tone = usePersonColor(contactName)
  const theirs = car?.driver === 'contact'
  const mine = car?.driver === 'me'
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 40,
        height: 40,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theirs
          ? tone
          : mine
            ? pale(theme.primary, theme.card, theme)
            : theme.track,
      }}
    >
      <Car
        size={20}
        color={theirs ? '#ffffff' : mine ? theme.primary : theme.muted}
      />
    </View>
  )
}
