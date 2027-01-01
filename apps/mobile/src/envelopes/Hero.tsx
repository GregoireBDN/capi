import { CalendarClock, Minus, Plus } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { heroCents, monthlyEffort, pagePlanText } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ink, pale, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { ProgressBar } from './ProgressBar'

export type AddOrWithdraw = 'add' | 'withdraw'

/**
 * The top of an envelope's page (#428; « A · Barre parlante », #1095): what
 * it holds as the big figure, its target in a ring beside it, its
 * progress, what it takes per month, then « Ajouter » and « Retirer ».
 */
export function Hero({
  envelope,
  color,
  onMove,
}: {
  envelope: EnvelopeDetailDto
  color: string
  onMove: (mode: AddOrWithdraw) => void
}) {
  const theme = useTheme()
  const cents = heroCents(envelope)
  const plan = pagePlanText(envelope)
  const effort = monthlyEffort(envelope)
  return (
    <BigFigure
      label={envelope.estimate ? 'Payé et de côté' : 'De côté'}
      value={formatWholeEuros(cents)}
      aside={
        envelope.targetCents !== null &&
        envelope.targetCents > 0 && (
          <TargetRing
            cents={cents}
            targetCents={envelope.targetCents}
            color={color}
          />
        )
      }
    >
      <View style={{ gap: 14 }}>
        <Progress envelope={envelope} />
        {effort && (
          <Card
            accessible
            accessibilityLabel={`${formatWholeEuros(effort.monthlyCents)} par mois pendant ${plural(effort.months, 'mois', 'mois')}`}
            style={{
              borderRadius: 30,
              padding: 12,
              gap: 13,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Disc icon={CalendarClock} color={color} />
            <View style={{ flex: 1 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}
              >
                <T size={21} weight={700} tabular>
                  {formatWholeEuros(effort.monthlyCents)}
                </T>
                <T size={16.5} color={theme.muted}>
                  / mois
                </T>
              </View>
              <T size={15.5} color={theme.muted}>
                pendant {plural(effort.months, 'mois', 'mois')}
              </T>
            </View>
          </Card>
        )}
        {plan && !effort && (
          <View
            style={{
              alignSelf: 'flex-start',
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 99,
              backgroundColor: theme.band,
            }}
          >
            <T size={16} weight={500}>
              {plan}
            </T>
          </View>
        )}
        {!envelope.archived && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <MoveKey
              icon={Plus}
              label="Ajouter"
              ink="#ffffff"
              fill={color}
              onPress={() => onMove('add')}
            />
            <MoveKey
              icon={Minus}
              label="Retirer"
              ink={ink(color, theme)}
              fill={pale(color, theme.background, theme)}
              disabled={envelope.totalCents <= 0}
              onPress={() => onMove('withdraw')}
            />
          </View>
        )}
      </View>
    </BigFigure>
  )
}

const RING = 92
const STROKE = 9
const RADIUS = (RING - STROKE) / 2
const TURN = 2 * Math.PI * RADIUS

/**
 * The goal beside the big figure (the owner, #1095): a ring in the
 * envelope's colour filled as far as the figure goes, « sur » and the
 * target inside.
 */
function TargetRing({
  cents,
  targetCents,
  color,
}: {
  cents: number
  targetCents: number
  color: string
}) {
  const theme = useTheme()
  const share = Math.min(Math.max(cents / targetCents, 0), 1)
  return (
    <View
      accessible
      accessibilityLabel={`sur ${formatWholeEuros(targetCents)}`}
      style={{ width: RING, height: RING }}
    >
      <Svg width={RING} height={RING}>
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeOpacity={0.16}
          strokeWidth={STROKE}
        />
        {share > 0 && (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${share * TURN} ${TURN}`}
            rotation={-90}
            origin={`${RING / 2}, ${RING / 2}`}
          />
        )}
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: STROKE + 3,
          right: STROKE + 3,
          top: 0,
          bottom: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T size={13} color={theme.muted} allowFontScaling={false}>
          sur
        </T>
        <T
          size={16}
          weight={700}
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          allowFontScaling={false}
        >
          {formatWholeEuros(targetCents)}
        </T>
      </View>
    </View>
  )
}

/** Under the big figure: its progress over the target, then « A payé ». */
function Progress({ envelope }: { envelope: EnvelopeDetailDto }) {
  const theme = useTheme()
  const itemised = envelope.estimate !== null
  return (
    <>
      {(itemised || envelope.targetCents !== null) && (
        <ProgressBar envelope={envelope} />
      )}
      {!itemised && envelope.paidCents !== 0 && (
        <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
          A payé {formatWholeEuros(envelope.paidCents)}
        </T>
      )}
    </>
  )
}

/**
 * « Ajouter » and « Retirer » as two wide keys (the owner, #1095): add
 * solid in the envelope's colour, withdraw in its tint.
 */
function MoveKey({
  icon: Icon,
  label,
  ink: text,
  fill,
  disabled = false,
  onPress,
}: {
  icon: LucideIcon
  label: string
  ink: string
  fill: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Press
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={() => {
        haptic.open()
        onPress()
      }}
      style={{
        flex: 1,
        height: 54,
        borderRadius: 27,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
        backgroundColor: fill,
      }}
    >
      <Icon size={21} color={text} />
      <T weight={700} color={text}>
        {label}
      </T>
    </Press>
  )
}
