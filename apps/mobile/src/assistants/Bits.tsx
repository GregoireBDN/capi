import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/** A few words on a tinted pill: a rule, a state. */
export function Pill({
  icon: Icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: string
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={children}
      style={{
        alignSelf: 'flex-start',
        minHeight: 34,
        borderRadius: 17,
        paddingHorizontal: 12,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: mix(color, theme.panel, 0.13),
      }}
    >
      <Icon size={17} color={color} />
      <T size={15.5} weight={500}>
        {children}
      </T>
    </View>
  )
}

/** Something to copy, shown whole: a key, an address. */
export function Shown({
  label,
  children,
}: {
  label: string
  children: string
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <T size={15.5} color={theme.muted}>
        {label}
      </T>
      <Card accessible accessibilityLabel={label} style={{ padding: 14 }}>
        <T size={16} weight={500} selectable>
          {children}
        </T>
      </Card>
    </View>
  )
}

/** Numbered steps, a line or two each. */
export function Steps({ steps }: { steps: readonly string[] }) {
  const theme = useTheme()
  return (
    <View style={{ gap: 12 }}>
      {steps.map((step, index) => (
        <View key={step} style={{ flexDirection: 'row', gap: 11 }}>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.band,
            }}
          >
            <T size={14.5} weight={600} color={theme.primary} tabular>
              {index + 1}
            </T>
          </View>
          <T size={16.5} style={{ flex: 1 }}>
            {step}
          </T>
        </View>
      ))}
    </View>
  )
}
