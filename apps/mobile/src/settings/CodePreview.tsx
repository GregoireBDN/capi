import { RECOVERY_KEY_PANEL, RECOVERY_KEY_PREVIEW } from '@capi/shared/security'
import { ShieldCheck } from 'lucide-react-native'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code not made yet (eight cases of stars since
 * 2026-12-30, blurred letters were « bizarre ») and what it is for in one
 * sentence. The welcome's last screen and the « Code anti-oubli »
 * panel show the same one.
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
 * The code in white on a card filled with the primary colour, on the « Code
 * anti-oubli » panel (the owner's choice 2026-12-30, « Huit cases », « avec
 * des étoiles »: blurred letters were « bizarre »): eight cases of four
 * stars until the code is made, then `code`, the real one, in the same cases.
 */
export function CodeCard({ code }: { code?: string }) {
  const theme = useTheme()
  const groups = code ? code.split('-') : RECOVERY_KEY_PREVIEW.groups
  return (
    <View
      accessible={!!code}
      accessibilityLabel={code ? RECOVERY_KEY_PANEL.title : undefined}
      accessibilityElementsHidden={!code}
      importantForAccessibility={code ? 'yes' : 'no-hide-descendants'}
      style={{
        borderRadius: radii.card,
        backgroundColor: theme.primary,
        padding: 16,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ShieldCheck size={18} color={theme.onPrimary} />
        <T size={14} weight={600} color={theme.onPrimary}>
          {RECOVERY_KEY_PANEL.card}
        </T>
      </View>
      <Cases
        groups={groups}
        fill={mix(theme.onPrimary, theme.primary, 0.2)}
        color={theme.onPrimary}
        shown={!!code}
      />
    </View>
  )
}

/** The cases in the card's own colours: read inside it, on a blue screen too. */
function PaleCases() {
  const theme = useTheme()
  return (
    <Cases
      groups={RECOVERY_KEY_PREVIEW.groups}
      fill={mix(theme.primary, theme.card, 0.12)}
      color={theme.primary}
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
