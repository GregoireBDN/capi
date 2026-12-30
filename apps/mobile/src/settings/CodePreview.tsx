import { RECOVERY_KEY_PREVIEW } from '@capi/shared/security'
import { Platform, View } from 'react-native'
import { useTheme } from '#/lib/theme'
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

/**
 * The drawing alone; `big` is the one straight on the « Code anti-oubli »
 * panel (the owner's choice 2026-12-30, « Code seul, une phrase »).
 */
export function BlurredCode({ big = false }: { big?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          alignSelf: 'stretch',
          flexDirection: 'row',
          flexWrap: 'wrap',
          rowGap: big ? 14 : 10,
          paddingVertical: big ? 8 : 0,
        },
        BLURRED,
      ]}
    >
      {RECOVERY_KEY_PREVIEW.groups.map((group) => (
        <T
          key={group}
          size={big ? 22 : 17}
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
