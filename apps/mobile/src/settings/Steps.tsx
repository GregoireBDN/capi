import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'

export interface StepMark<TStep extends string> {
  key: TStep
  label: string
  icon: LucideIcon
}

/** Where the steps are: three discs, the current one in colour. */
export function Progress<TStep extends string>({
  steps,
  step,
}: {
  steps: readonly StepMark<TStep>[]
  step: TStep
}) {
  const theme = useTheme()
  const at = steps.findIndex(({ key }) => key === step)
  return (
    <View
      accessible
      accessibilityLabel={`Étape ${at + 1} sur ${steps.length} : ${steps[at]?.label}`}
      style={{ flexDirection: 'row', justifyContent: 'center', gap: 22 }}
    >
      {steps.map(({ key, label, icon }, index) => (
        <View key={key} style={{ alignItems: 'center', gap: 6, width: 72 }}>
          <Disc
            icon={icon}
            size={44}
            solid={index === at}
            color={index <= at ? theme.primary : theme.muted}
          />
          <T
            size={15}
            weight={index === at ? 600 : 400}
            color={index === at ? theme.foreground : theme.muted}
          >
            {label}
          </T>
        </View>
      ))}
    </View>
  )
}

/** The step's big round icon and its few words. */
export function Head({
  icon,
  color,
  children,
}: {
  icon: LucideIcon
  color: string
  children: string
}) {
  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <Disc icon={icon} color={color} size={80} />
      <T size={22} weight={600} accessibilityRole="header">
        {children}
      </T>
    </View>
  )
}
