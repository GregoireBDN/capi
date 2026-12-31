import { ArrowRight, User } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Circle, Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { T } from '#/ui/T'
import { PersonDisc } from './PersonDisc'

/**
 * The blue of the picture sent to the person (#1213): Capi's blue, the
 * same in light and dark. The person's page no longer wears it (the
 * owner's « Sans carte », 2026-12-30); the picture does.
 */
const BLUE = { from: '#5b8ef5', mid: '#2f63e0', to: '#1b3fa6' }
const DEEP = '#0f2a7a'
const WHITE = '#ffffff'
const GLASS = '#ffffff26'

/** The picture's gradient, light and rings, behind the content. */
export function Shine({ id = 'owed-blue' }: { id?: string }) {
  // A browser looks a gradient up by its id in the whole page, and finds
  // nothing to paint when the first one sits in a hidden screen: the
  // picture, drawn over the person's page, names its own.
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={BLUE.from} />
          <Stop offset="0.55" stopColor={BLUE.mid} />
          <Stop offset="1" stopColor={BLUE.to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
      {[150, 128, 106, 84, 62, 40].map((radius) => (
        <Circle
          key={radius}
          cx="92%"
          cy="12%"
          r={radius}
          fill="none"
          stroke={WHITE}
          strokeOpacity={0.11}
          strokeWidth={2}
        />
      ))}
    </Svg>
  )
}

/** « Vous → Camille » in a glass pill, the payer first. */
export function WhoPays({
  name,
  theyPay,
  me: myName = 'Vous',
}: {
  name: string
  theyPay: boolean
  /** How the owner is named: « Moi » on the picture he sends. */
  me?: string
}) {
  const me = (
    <Side label={myName} end={theyPay}>
      <View
        style={[
          styles.dot,
          {
            width: 34,
            height: 34,
            backgroundColor: DEEP,
            borderWidth: 2,
            borderColor: WHITE,
          },
        ]}
      >
        <User size={18} color={WHITE} />
      </View>
    </Side>
  )
  const them = (
    <Side label={name} end={!theyPay}>
      <PersonDisc name={name} size={34} ring={WHITE} />
    </Side>
  )
  return (
    <View
      style={{
        marginTop: 18,
        height: 52,
        gap: 8,
        paddingHorizontal: 8,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: '#ffffff4d',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: GLASS,
      }}
    >
      {theyPay ? them : me}
      <View style={[styles.dot, { width: 28, height: 28 }]}>
        <ArrowRight size={18} color={BLUE.mid} strokeWidth={2.6} />
      </View>
      {theyPay ? me : them}
    </View>
  )
}

function Side({
  label,
  end,
  children,
}: {
  label: string
  end: boolean
  children: ReactNode
}) {
  return (
    <View
      style={{
        flex: 1,
        gap: 8,
        flexDirection: end ? 'row-reverse' : 'row',
        alignItems: 'center',
      }}
    >
      {children}
      <T
        size={16}
        weight={600}
        color={WHITE}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {label}
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  dot: {
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WHITE,
  },
})
