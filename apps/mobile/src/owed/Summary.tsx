import { currentMonth } from '@capi/shared/calendar'
import { paidAhead } from '@capi/shared/owed'
import {
  comingLines,
  defaultTicks,
  transferRecap,
} from '@capi/shared/transfer-recap'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, HandCoins, User } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Circle, Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import type { ContactOwedDto } from '#/api/types.gen'
import { dayNumber, shortDay, shortMonth } from '#/lib/days'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { shortCents } from './format'
import { openRefund } from './open'
import { PersonDisc } from './PersonDisc'
import { payAheadQuery } from './queries'

/**
 * The picture's own colours (#1213): Capi's blue, the same in light and
 * dark, as on the image sent to the person.
 */
const BLUE = { from: '#5b8ef5', mid: '#2f63e0', to: '#1b3fa6' }
const INK = '#1d4ed8'
const DEEP = '#0f2a7a'
const WHITE = '#ffffff'
const GLASS = '#ffffff26'
const RADIUS = 30

/**
 * The transfer the refund asks for, the same figure as the web page's
 * (#1213): what is open today plus every charge to come this month, and the
 * day of the last one. What is open today while the charges load.
 */
function useRefund(data: ContactOwedDto): {
  net: number
  until: string | null
} {
  const charges = useQuery(payAheadQuery(data.contact.id)).data?.charges
  if (!charges)
    return {
      net: data.contact.owedToMeCents - data.contact.iOweCents,
      until: null,
    }
  const recap = transferRecap(data, charges, {
    ticks: defaultTicks(comingLines(charges)),
    from: `${currentMonth()}-01`,
  })
  const until =
    recap.ticked
      .map((line) => line.date)
      .sort()
      .at(-1) ?? null
  return { net: recap.netCents, until }
}

/**
 * The top of a person's page as the picture sent to them (#1213, the
 * owner's « A · Carte de l'image »): a card in Capi's blue, « Virement à
 * faire », the figure in white (the refund's own total, the charges to come
 * included), the day it covers up to as a calendar leaf, who sends it to
 * whom in a glass pill, then « Voir le remboursement » in white. Nothing open and nothing to come: « Tout est déjà
 * payé »; what they sent ahead reads « 30 € déjà avancé ».
 */
export function Summary({ data }: { data: ContactOwedDto }) {
  const { name } = data.contact
  const { net, until } = useRefund(data)
  const ahead = paidAhead(data.expected)
  const settled = net === 0 && until === null
  const heading = settled ? name : net === 0 ? 'Quittes' : 'Virement à faire'
  const spoken = settled
    ? `${name}, tout est déjà payé`
    : net === 0
      ? 'Quittes'
      : `${net < 0 ? `Vous devez à ${name}` : `${name} vous doit`} ${shortCents(Math.abs(net))}${until ? `, jusqu’au ${shortDay(until)}` : ''}`
  return (
    <View
      style={{
        borderRadius: RADIUS,
        overflow: 'hidden',
        padding: 18,
        boxShadow: `0 14px 30px -14px ${BLUE.mid}`,
      }}
    >
      <Shine />
      <View
        accessible
        accessibilityLabel={
          ahead ? `${spoken}, ${shortCents(ahead.cents)} déjà avancé` : spoken
        }
      >
        {until && <DueLeaf date={until} />}
        <T
          size={13}
          weight={600}
          color="#ffffffcc"
          style={{ letterSpacing: 1.6, textTransform: 'uppercase' }}
        >
          {heading}
        </T>
        {settled ? (
          <View
            style={{
              marginTop: 10,
              gap: 10,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View style={[styles.dot, { width: 36, height: 36 }]}>
              <Check size={22} color={BLUE.mid} strokeWidth={3} />
            </View>
            <T size={23} weight={700} color={WHITE} style={{ flexShrink: 1 }}>
              Tout est déjà payé
            </T>
          </View>
        ) : (
          <T
            size={60}
            weight="figure"
            color={WHITE}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1}
            // Room for the calendar leaf beside it.
            style={{ marginTop: 2, marginRight: until ? 64 : 0 }}
          >
            {shortCents(Math.abs(net))}
          </T>
        )}
        {ahead && (
          <View style={{ marginTop: 10, flexDirection: 'row' }}>
            <Tag>{`${shortCents(ahead.cents)} déjà avancé`}</Tag>
          </View>
        )}
        {net !== 0 && <WhoPays name={name} theyPay={net > 0} />}
      </View>
      {!settled && (
        <Press
          sink={0.98}
          accessibilityLabel="Voir le remboursement"
          onPress={() => openRefund(data.contact.id)}
          style={{
            marginTop: 14,
            height: 52,
            gap: 8,
            borderRadius: 18,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: WHITE,
            boxShadow: `0 8px 20px -10px ${DEEP}`,
          }}
        >
          <HandCoins size={20} color={INK} />
          <T size={17} weight={700} color={INK} numberOfLines={1}>
            Voir le remboursement
          </T>
        </Press>
      )}
    </View>
  )
}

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

/**
 * The day the transfer covers up to, as a small calendar leaf in the
 * card's corner (the owner's « 2 · Petit calendrier »): no words.
 */
function DueLeaf({ date }: { date: string }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: 18,
        right: 18,
        width: 54,
        borderRadius: 14,
        overflow: 'hidden',
        backgroundColor: WHITE,
        boxShadow: `0 6px 14px -6px ${DEEP}`,
      }}
    >
      <View style={{ paddingVertical: 2, backgroundColor: INK }}>
        <T
          size={11}
          weight={700}
          color={WHITE}
          allowFontScaling={false}
          style={{ textAlign: 'center', textTransform: 'uppercase' }}
        >
          {shortMonth(date)}
        </T>
      </View>
      <T
        size={23}
        weight={700}
        color={INK}
        tabular
        allowFontScaling={false}
        style={{ textAlign: 'center', paddingVertical: 2 }}
      >
        {dayNumber(date)}
      </T>
    </View>
  )
}

function Tag({ children }: { children: string }) {
  return (
    <View
      style={{
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 99,
        flexShrink: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: GLASS,
      }}
    >
      <Check size={16} color={WHITE} strokeWidth={2.6} />
      <T
        size={14.5}
        weight={600}
        color={WHITE}
        tabular
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {children}
      </T>
    </View>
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
