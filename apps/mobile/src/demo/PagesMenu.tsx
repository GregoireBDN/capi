import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import type { DemoTarget } from '@capi/shared/guided-demo'
import {
  DEMO_CURVE,
  DEMO_CURVE_AREA,
  DEMO_CURVE_PATH,
  DEMO_DEBT_CENTS,
  DEMO_ENVELOPE,
  DEMO_FRIENDS,
  DEMO_WORTH,
  DEMO_WORTH_PARTS,
} from '@capi/shared/guided-demo-figures'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import { FAMILY_COLORS } from '@capi/shared/palette'
import {
  ChevronRight,
  FileUp,
  Flag,
  Landmark,
  LayoutGrid,
  NotebookPen,
  PiggyBank,
  Plane,
  Users,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Pops, useLasts } from './motion'
import { BIG, Card, Count, Label, Line, PageTop, S, Spot } from './parts'
import { useStage } from './use-stage'

interface MenuRow {
  label: string
  icon: LucideIcon
  color: string
  spot?: DemoTarget
}

const MENU: readonly MenuRow[] = [
  { label: 'Bilans', icon: NotebookPen, color: FAMILY_COLORS.bank },
  {
    label: 'Patrimoine',
    icon: Landmark,
    color: FAMILY_COLORS.home,
    spot: 'nav-worth',
  },
  {
    label: 'Remboursements',
    icon: Users,
    color: FAMILY_COLORS.eating,
    spot: 'nav-owed',
  },
  { label: 'Réserves', icon: PiggyBank, color: FAMILY_COLORS.leisure },
  { label: 'Relevés', icon: FileUp, color: FAMILY_COLORS.moving },
]

/** « Menu »: the pages the tab bar has no room for. */
export function Menu() {
  const theme = useTheme()
  return (
    <>
      <PageTop icon={LayoutGrid} title="Menu" />
      {MENU.map(({ label, icon, color, spot }) => {
        const row = (
          <Card key={label} style={{ marginBottom: 9, paddingVertical: 0 }}>
            <Line
              disc={<Disc icon={icon} color={color} size={40} />}
              label={label}
              end={<ChevronRight size={22} color={theme.muted} />}
            />
          </Card>
        )
        return spot ? (
          <Spot key={label} name={spot}>
            {row}
          </Spot>
        ) : (
          row
        )
      })}
    </>
  )
}

/** « Remboursements »: who owes what, the first amount counted up. */
export function Owed() {
  const theme = useTheme()
  const { scene } = useStage()
  const [friend, other] = DEMO_FRIENDS
  const person = (name: string, note: string, end: ReactNode) => (
    <Card style={{ marginBottom: 10 }}>
      <Line
        disc={
          <Disc
            letters={initials(name)}
            color={theme.primary}
            solid
            size={40}
          />
        }
        label={name}
        note={note}
        end={end}
      />
    </Card>
  )
  return (
    <>
      <PageTop icon={Users} title="Remboursements" />
      {person(
        friend,
        'te doit',
        <Count
          size={22}
          weight={600}
          tabular
          color={theme.good}
          value={scene.owedCents}
          ms={DEMO_COUNTS.owed}
          format={(cents) => `+${formatWholeEuros(cents)}`}
        />,
      )}
      {person(
        other,
        'tu lui dois',
        <S size={22} weight={600} tabular>
          {formatWholeEuros(-DEMO_DEBT_CENTS)}
        </S>,
      )}
    </>
  )
}

const TRACK = 52

/** « Réserves »: the envelope the assistant made flies to its day. */
export function Envelopes() {
  const theme = useTheme()
  const { scene } = useStage()
  const { label, color, targetCents, monthCents, months } = DEMO_ENVELOPE
  const aside = scene.months * monthCents
  return (
    <>
      <PageTop icon={PiggyBank} title="Réserves" />
      <Label>
        {scene.months === 0
          ? 'De côté'
          : `De côté en ${months[scene.months - 1].toLowerCase()}`}
      </Label>
      <Count
        {...BIG}
        value={aside}
        ms={240}
        format={formatWholeEuros}
        style={{ marginBottom: 14 }}
      />
      {scene.made && (
        <Pops>
          <Card style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <S size={20} weight={600}>
                {label}
              </S>
              <S size={20} weight={600} color={theme.good}>
                +{formatWholeEuros(monthCents)} par mois
              </S>
            </View>
            <Flight share={aside / targetCents} color={color} />
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <Label>{formatWholeEuros(targetCents)}</Label>
              <Label>pour juin</Label>
            </View>
          </Card>
        </Pops>
      )}
    </>
  )
}

/** A plane on its way to the flag. */
function Flight({ share, color }: { share: number; color: string }) {
  const theme = useTheme()
  const lasts = useLasts()
  return (
    <View
      style={{
        height: TRACK,
        marginTop: 12,
        marginBottom: 10,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: mix(color, theme.card, 0.16),
      }}
    >
      <View style={{ position: 'absolute', top: 14, right: 16 }}>
        <Flag size={24} color={color} />
      </View>
      <Animated.View
        style={{
          height: TRACK,
          minWidth: TRACK,
          width: `${share * 100}%`,
          borderRadius: TRACK / 2,
          alignItems: 'flex-end',
          backgroundColor: mix(color, theme.card, 0.45),
          transitionProperty: 'width',
          transitionDuration: lasts(300),
        }}
      >
        <Disc icon={Plane} color={color} solid size={TRACK} />
      </Animated.View>
    </View>
  )
}

/** « Patrimoine »: all there is, and the year behind it under the finger. */
export function Worth() {
  const theme = useTheme()
  const { scene, tight, tiny } = useStage()
  const lasts = useLasts()
  const at = DEMO_WORTH[scene.month]
  const room = tight ? 96 : 150
  return (
    <>
      <PageTop icon={Landmark} title="Patrimoine" />
      <Label>{at.month}</Label>
      <S {...BIG}>{formatWholeEuros(at.cents)}</S>
      {!tiny && (
        <View
          style={{
            flexDirection: 'row',
            gap: 4,
            height: tight ? 64 : 88,
            marginVertical: 12,
          }}
        >
          {DEMO_WORTH_PARTS.map(({ label, cents, tone }, place) => (
            <View
              key={label}
              style={{
                flex: [1.35, 1, 0.8][place],
                borderRadius: 13,
                paddingHorizontal: 12,
                paddingVertical: 9,
                backgroundColor: theme[tone],
              }}
            >
              <S size={15} weight={600} color="#ffffff">
                {label}
              </S>
              <S size={17} weight={600} color="#ffffff" numberOfLines={1}>
                {formatWholeEuros(cents)}
              </S>
            </View>
          ))}
        </View>
      )}
      <Card style={{ paddingHorizontal: 20, paddingVertical: 18 }}>
        <View style={{ height: room }}>
          <Svg
            width="100%"
            height={room}
            viewBox={`0 0 ${DEMO_CURVE.width} ${DEMO_CURVE.height}`}
            preserveAspectRatio="none"
          >
            <Path
              d={DEMO_CURVE_AREA}
              fill={mix(theme.primary, theme.card, 0.12)}
            />
            <Path
              d={DEMO_CURVE_PATH}
              fill="none"
              stroke={theme.primary}
              strokeWidth={3}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </Svg>
          {DEMO_WORTH.map(({ x, y }, month) => (
            <View
              key={month}
              style={{
                position: 'absolute',
                left: `${x * 100}%`,
                top: y * room,
              }}
            >
              <Spot name={`month-${month}`} style={{ width: 1, height: 1 }} />
            </View>
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              left: `${at.x * 100}%`,
              top: at.y * room,
              width: 18,
              height: 18,
              marginLeft: -9,
              marginTop: -9,
              borderRadius: 9,
              borderWidth: 3,
              borderColor: theme.card,
              backgroundColor: theme.primary,
              transitionProperty: ['left', 'top'],
              transitionDuration: lasts(100),
              transitionTimingFunction: 'linear',
            }}
          />
        </View>
      </Card>
    </>
  )
}
