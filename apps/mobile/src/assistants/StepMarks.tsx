import type { AssistantStep, ConnectWay } from '@capi/shared/assistant-steps'
import {
  BookOpen,
  Check,
  Globe,
  Laptop,
  Plus,
  RefreshCw,
  Smartphone,
  Terminal,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** Each step's icon, the web's own (`assistantSteps`, #1788). */
const WAY_ICONS: Record<ConnectWay, LucideIcon> = {
  mac: Laptop,
  connector: Smartphone,
  chatgpt: Globe,
  'gemini-cli': Terminal,
  'gemini-app': Globe,
  skill: BookOpen,
}

/** A step's round on an assistant's card: full blue once done, pale before. */
export function StepDisc({ step }: { step: AssistantStep }) {
  const theme = useTheme()
  const Icon = WAY_ICONS[step.way]
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: step.done ? theme.primary : theme.band,
      }}
    >
      <Icon
        size={15}
        color={
          step.done ? theme.onPrimary : mix(theme.primary, theme.card, 0.55)
        }
      />
    </View>
  )
}

/**
 * A step as a big tile of an assistant's window (« Trois grandes tuiles »,
 * #1788): blue with ✓ once done, white with + while to do; the chosen one
 * is ringed, its steps under the tiles.
 */
export function StepTile({
  step,
  chosen,
  onPress,
}: {
  step: AssistantStep
  chosen: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const Icon = WAY_ICONS[step.way]
  const Mark = step.done ? Check : step.stale ? RefreshCw : Plus
  const ink = step.done ? theme.onPrimary : theme.primary
  return (
    <Press
      accessibilityLabel={`${step.name}, ${step.done ? 'fait' : 'à faire'}`}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      style={{
        flex: 1,
        maxWidth: 124,
        aspectRatio: 1 / 1.1,
        borderRadius: radii.card,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: step.done ? theme.primary : theme.card,
        boxShadow: chosen
          ? `0 0 0 2.5px ${mix(theme.primary, theme.panel, step.done ? 0.35 : 1)}`
          : theme.shadow,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 8,
          right: 8,
          width: 22,
          height: 22,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: step.done ? theme.onPrimary : theme.band,
        }}
      >
        <Mark size={13} color={theme.primary} strokeWidth={3} />
      </View>
      <Icon size={30} color={ink} strokeWidth={1.8} />
      <T
        size={15}
        weight={600}
        color={step.done ? theme.onPrimary : theme.foreground}
        numberOfLines={1}
      >
        {step.label}
      </T>
    </Press>
  )
}
