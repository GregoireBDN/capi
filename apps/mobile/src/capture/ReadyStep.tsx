import { readyHeard } from '@capi/shared/capture-setup'
import type { SetupReady } from '@capi/shared/capture-setup'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { SETUP_ICONS } from './setup-icons'
import { SwitchScene } from './SwitchScene'
import { WayCard } from './WayCard'

/** A word to find and tap in Raccourcis. */
function Chip({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        borderRadius: 999,
        minHeight: 32,
        justifyContent: 'center',
        paddingHorizontal: 13,
        backgroundColor: theme.primary,
      }}
    >
      <T size={16} weight={600} color={theme.onPrimary}>
        {children}
      </T>
    </View>
  )
}

/** A verb, then what to tap: on one line when it fits. */
function Line({ verb, tap }: { verb: string; tap: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        columnGap: 9,
        rowGap: 6,
      }}
    >
      <T size={17} weight={500}>
        {verb}
      </T>
      <Chip>{tap}</Chip>
    </View>
  )
}

/** Linked: how to use it, or the switch left to turn on (#1821). */
export function ReadyStep({ ready }: { ready: SetupReady }) {
  const theme = useTheme()
  return (
    <WayCard>
      <View
        accessible
        accessibilityLabel={readyHeard(ready)}
        style={{ alignItems: 'center', gap: ready.switchOn ? 22 : 13 }}
      >
        {!ready.switchOn && (
          <Disc
            icon={SETUP_ICONS[ready.icon]}
            color={theme.primary}
            size={72}
            solid
          />
        )}
        <T size={24} weight={600} style={{ textAlign: 'center' }}>
          {ready.say}
        </T>
        {/* A switch to find is shown, not told (the owner, 2026-12-31). */}
        {ready.switchOn ? (
          <SwitchScene />
        ) : (
          ready.does.map(({ verb, tap }) => (
            <Line key={tap} verb={verb} tap={tap} />
          ))
        )}
      </View>
    </WayCard>
  )
}
