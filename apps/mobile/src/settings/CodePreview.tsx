import { RECOVERY_KEY_PANEL, RECOVERY_KEY_PREVIEW } from '@capi/shared/security'
import { ShieldCheck } from 'lucide-react-native'
import { Platform, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/** The code not made yet: its drawing, out of focus. */
const BLURRED = Platform.select({
  web: { filter: 'blur(5px)' },
  default: { filter: [{ blur: 5 }] },
})

/**
 * The recovery code before it is made (#1568, the owner's choice « Le code
 * flouté »): a card with the code drawn out of focus and what it is for in
 * one sentence. The welcome's last screen and the « Code anti-oubli »
 * panel show the same one.
 */
export function CodePreview() {
  const theme = useTheme()
  return (
    <Card style={{ padding: 16, gap: 10, alignItems: 'center' }}>
      <T size={13} weight={600} color={theme.muted}>
        {RECOVERY_KEY_PREVIEW.label}
      </T>
      <BlurredCode />
      <T weight={500} style={{ textAlign: 'center' }}>
        {RECOVERY_KEY_PREVIEW.about}
      </T>
    </Card>
  )
}

/** The drawing alone, out of focus. */
function BlurredCode() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[GROUPS, BLURRED]}
    >
      {RECOVERY_KEY_PREVIEW.groups.map((group) => (
        <T
          key={group}
          size={17}
          weight={600}
          tabular
          style={{ width: '25%', textAlign: 'center' }}
        >
          {group}
        </T>
      ))}
    </View>
  )
}

const GROUPS = {
  alignSelf: 'stretch',
  flexDirection: 'row',
  flexWrap: 'wrap',
  rowGap: 10,
} as const

/**
 * The code in white on a card filled with the primary colour, on the « Code
 * anti-oubli » panel (the owner's choice 2026-12-30, « Code sur une carte
 * bleue »): the drawing out of focus until the code is made, then `code`,
 * the real one, to keep.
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
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 20,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ShieldCheck size={18} color={theme.onPrimary} />
        <T size={14} weight={600} color={theme.onPrimary}>
          {RECOVERY_KEY_PANEL.card}
        </T>
      </View>
      <View style={[GROUPS, { rowGap: 12 }, code ? null : BLURRED]}>
        {groups.map((group, index) => (
          <T
            key={index}
            size={19}
            weight={600}
            tabular
            selectable={!!code}
            color={theme.onPrimary}
            style={{ width: '25%', textAlign: 'center' }}
          >
            {group}
          </T>
        ))}
      </View>
    </View>
  )
}
