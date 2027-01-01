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
import { menuBlocks, menuLook } from '@capi/shared/menu-list'
import type { MenuPath } from '@capi/shared/menu-list'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import {
  ChevronRight,
  Flag,
  Landmark,
  LayoutGrid,
  PiggyBank,
  Plane,
  Users,
} from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { NavTile } from '#/ui/NavRow'
import { Pops, useLasts } from './motion'
import {
  BIG,
  Card,
  Count,
  Label,
  Line,
  PageTop,
  S,
  Spot,
  TripDisc,
} from './parts'
import { useStage } from './use-stage'

const MENU: readonly { path: MenuPath; label: string; spot?: DemoTarget }[] = [
  { path: '/month-review', label: 'Bilans' },
  { path: '/accounts', label: 'Patrimoine', spot: 'nav-worth' },
  // Before Réserves: the pointer taps it, clear of the bar on a short phone.
  { path: '/owed', label: 'Remboursements', spot: 'nav-owed' },
  { path: '/reserves', label: 'Réserves' },
  { path: '/import', label: 'Relevés' },
]

/** « Menu »: the pages the tab bar has no room for, in blocks. */
export function Menu() {
  const theme = useTheme()
  return (
    <>
      <PageTop icon={LayoutGrid} title="Menu" />
      {menuBlocks(MENU, ({ path }) => path).map(({ label: block, items }) => (
        <Card key={block} style={{ marginBottom: 13 }}>
          {items.map(({ path, label, spot }) => {
            const row = (
              <Line
                key={path}
                disc={<NavTile {...menuLook(path)} />}
                label={label}
                end={<ChevronRight size={22} color={theme.muted} />}
              />
            )
            return spot ? (
              <Spot key={path} name={spot}>
                {row}
              </Spot>
            ) : (
              row
            )
          })}
        </Card>
      ))}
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

/** An expense of the trip, kept in its envelope. */
function TripLine({ at }: { at: number }) {
  const { tight } = useStage()
  const { label, icon, cents } = DEMO_ENVELOPE.lines[at]
  return (
    <View
      style={{
        minHeight: tight ? 35 : 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <TripDisc icon={icon} />
      <S style={{ flex: 1 }}>{label}</S>
      <S weight={600} tabular>
        {formatWholeEuros(cents)}
      </S>
    </View>
  )
}

/** One of the months it takes, with what it put aside once it is there. */
function MonthAside({ at }: { at: number }) {
  const theme = useTheme()
  const { scene } = useStage()
  const there = at < scene.months
  return (
    <View style={{ flex: 1, alignItems: 'flex-end' }}>
      <View style={{ width: TRACK, height: 37, alignItems: 'center' }}>
        <S size={14} color={theme.muted} style={{ opacity: there ? 1 : 0.6 }}>
          {DEMO_ENVELOPE.months[at]}
        </S>
        {there && (
          <Pops>
            <S size={14} weight={600} color={theme.good} numberOfLines={1}>
              +{formatWholeEuros(DEMO_ENVELOPE.monthCents)}
            </S>
          </Pops>
        )}
      </View>
    </View>
  )
}

/**
 * « Réserves »: the envelope the assistant made, with each expense of the
 * trip. It starts empty, then each month puts its part in it and the plane
 * goes on to its flag.
 */
export function Envelopes() {
  const { scene, tight } = useStage()
  const color = useTheme().primary
  const { label, targetCents, monthCents, months, lines } = DEMO_ENVELOPE
  const aside = scene.months * monthCents
  return (
    <>
      <PageTop icon={PiggyBank} title="Réserves" />
      {!scene.made && <Label>Rien de côté pour l’instant</Label>}
      {scene.made && (
        <Pops>
          <Card
            style={{ paddingHorizontal: 18, paddingVertical: tight ? 12 : 16 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <S size={20} weight={600} style={{ flex: 1 }}>
                {label}
              </S>
              <Count
                size={20}
                weight={600}
                tabular
                value={aside}
                ms={360}
                format={formatWholeEuros}
              />
              <Label> sur {formatWholeEuros(targetCents)}</Label>
            </View>
            <Flight share={aside / targetCents} color={color} />
            <View style={{ flexDirection: 'row' }}>
              {months.map((month, at) => (
                <MonthAside key={month} at={at} />
              ))}
            </View>
          </Card>
        </Pops>
      )}
      {scene.made && (
        <Pops after={120}>
          <Card
            style={{ marginTop: 10, paddingHorizontal: 16, paddingVertical: 6 }}
          >
            {lines.map(({ label: line }, at) => (
              <TripLine key={line} at={at} />
            ))}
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
        marginBottom: 8,
        borderRadius: TRACK / 2,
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
          transitionDuration: lasts(400),
        }}
      >
        <Disc icon={Plane} color={color} solid size={TRACK} />
      </Animated.View>
    </View>
  )
}

/**
 * « Patrimoine »: all there is and what it is made of, in the month the
 * finger is over on the curve.
 */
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
          {DEMO_WORTH_PARTS.map(({ label, tone }, part) => (
            <View
              key={label}
              style={{
                flexGrow: at.partsCents[part],
                flexBasis: 0,
                minWidth: 88,
                borderRadius: 13,
                paddingHorizontal: 12,
                paddingVertical: 9,
                backgroundColor: theme[tone],
              }}
            >
              <S size={15} weight={600} color="#ffffff">
                {label}
              </S>
              <S
                size={17}
                weight={600}
                color="#ffffff"
                numberOfLines={1}
                tabular
              >
                {formatWholeEuros(at.partsCents[part])}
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
