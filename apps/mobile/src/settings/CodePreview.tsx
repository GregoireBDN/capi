import { RECOVERY_KEY_PREVIEW } from '@capi/shared/security'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code not made yet (eight cases of stars since
 * 2026-12-30, blurred letters were « bizarre ») and what it is for in one
 * sentence. On the code's blue screen, at the end of the welcome and from
 * Réglages › Sécurité.
 */
export function CodePreview() {
  const theme = useTheme()
  return (
    <Card style={{ padding: 16, gap: 10, alignItems: 'center' }}>
      <T size={13} weight={600} color={theme.muted}>
        {RECOVERY_KEY_PREVIEW.label}
      </T>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ alignSelf: 'stretch' }}
      >
        <PaleCases />
      </View>
      <T weight={500} style={{ textAlign: 'center' }}>
        {RECOVERY_KEY_PREVIEW.about}
      </T>
    </Card>
  )
}

const STARS = [0, 1, 2, 3]

/** One of Capi's stars: three bars with round ends, as hidden amounts. */
function Star({ color }: { color: string }) {
  return (
    <Svg width={10} height={10} viewBox="-5 -5 10 10">
      <Path
        d="M0-3.6V3.6M-3.12-1.8 3.12 1.8M-3.12 1.8 3.12-1.8"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  )
}

/**
 * The code once made, in the same eight cases (the owner, 2026-12-30:
 * the real code takes the place of the stars), on its white card.
 */
export function CodeShown({ code }: { code: string }) {
  return (
    <Card
      accessible
      accessibilityLabel="Code anti-oubli"
      style={{ padding: 16 }}
    >
      <PaleCases code={code} />
    </Card>
  )
}

/** The cases in the card's own colours: read inside it, on a blue screen too. */
function PaleCases({ code }: { code?: string }) {
  const theme = useTheme()
  return (
    <Cases
      groups={code ? code.split('-') : RECOVERY_KEY_PREVIEW.groups}
      fill={mix(theme.primary, theme.card, 0.12)}
      color={code ? theme.foreground : theme.primary}
      shown={!!code}
    />
  )
}

/** Eight cases: four stars each, or the groups of the real code. */
function Cases({
  groups,
  fill,
  color,
  shown = false,
}: {
  groups: readonly string[]
  fill: string
  color: string
  shown?: boolean
}) {
  return (
    <View
      style={{
        alignSelf: 'stretch',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      {groups.map((group, index) => (
        <View
          key={index}
          style={{
            flexBasis: '22%',
            flexGrow: 1,
            height: 36,
            borderRadius: 12,
            backgroundColor: fill,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
          }}
        >
          {shown ? (
            <T size={15} weight={600} tabular selectable color={color}>
              {group}
            </T>
          ) : (
            STARS.map((star) => <Star key={star} color={color} />)
          )}
        </View>
      ))}
    </View>
  )
}
