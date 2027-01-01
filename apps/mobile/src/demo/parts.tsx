import {
  DEMO_CATEGORIES,
  DEMO_ENVELOPE,
} from '@capi/shared/guided-demo-figures'
import type { DemoCategoryKey, DemoRow } from '@capi/shared/guided-demo-figures'
import type { DemoTarget } from '@capi/shared/guided-demo'
import { formatCents } from '@capi/shared/money'
import { CircleHelp } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card as WhiteCard } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import type { TProps } from '#/ui/T'
import { useCount, useLasts } from './motion'
import { useStage } from './use-stage'
import type { Box } from './use-stage'

/** The demo's text: part of a picture, so never at the phone's text size. */
export const S = (props: TProps) => (
  <T size={18} allowFontScaling={false} {...props} />
)

/** What the finger goes to and touches: it sinks under it. */
export function Spot({
  name,
  style,
  children,
}: {
  name: DemoTarget
  style?: ViewStyle
  children?: ReactNode
}) {
  const { play, place } = useStage()
  const lasts = useLasts()
  const sunk = play.down && play.glide?.to === name
  return (
    <Animated.View
      ref={(spot: Box | null) => place(name, spot)}
      // Kept by the phone as one view, so that it can be measured.
      collapsable={false}
      style={{
        ...style,
        transform: [{ scale: sunk ? 0.97 : 1 }],
        transitionProperty: 'transform',
        transitionDuration: lasts(150),
      }}
    >
      {children}
    </Animated.View>
  )
}

/** An amount, or a number, counted up to. */
export function Count({
  value,
  ms,
  from,
  format,
  ...props
}: TProps & {
  value: number
  ms: number
  from?: number
  format: (value: number) => string
}) {
  return <S {...props}>{format(useCount(value, ms, from))}</S>
}

/** A category in its disc; none yet, a question mark that then turns into it. */
export function CategoryDisc({ of }: { of: DemoCategoryKey | null }) {
  const category = of && DEMO_CATEGORIES[of]
  const still = useReducedMotion()
  return (
    <Animated.View
      key={of}
      entering={still || !of ? undefined : ZoomIn.duration(300)}
    >
      <Disc
        icon={category ? categoryIcon(category.icon) : CircleHelp}
        color={category ? category.color : null}
        size={40}
      />
    </Animated.View>
  )
}

/** A line of a list: its disc, its name and a few words, its end. */
export function Line({
  disc,
  label,
  note,
  end,
}: {
  disc: ReactNode
  label: string
  note?: string
  end?: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingHorizontal: 15,
      }}
    >
      {disc}
      <View style={{ flex: 1 }}>
        <S weight={500} numberOfLines={1}>
          {label}
        </S>
        {note && (
          <S size={15.5} color={theme.muted} numberOfLines={1}>
            {note}
          </S>
        )}
      </View>
      {end}
    </View>
  )
}

/** An operation; `sorted` false while it has no category. */
export function Operation({
  row,
  sorted = true,
  missing = 'Sans catégorie',
}: {
  row: DemoRow
  sorted?: boolean
  /** Under its label while it has none. */
  missing?: string
}) {
  const theme = useTheme()
  const name = row.note ?? DEMO_CATEGORIES[row.category].name
  return (
    <Line
      disc={<CategoryDisc of={sorted ? row.category : null} />}
      label={row.label}
      note={sorted ? name : missing}
      end={
        // Money in is green.
        <S weight={600} tabular color={row.cents > 0 ? theme.good : undefined}>
          {row.cents > 0 && '+'}
          {formatCents(row.cents)}
        </S>
      }
    />
  )
}

export const Card = ({
  style,
  children,
}: {
  style?: ViewStyle
  children: ReactNode
}) => (
  <WhiteCard style={{ borderRadius: 24, paddingVertical: 5, ...style }}>
    {children}
  </WhiteCard>
)

/** The top of a page: its tile, its name, the month under it. */
export function PageTop({
  icon: Icon,
  title,
  note,
}: {
  icon: LucideIcon
  title: string
  note?: string
}) {
  const theme = useTheme()
  const { tight, tiny } = useStage()
  const side = tiny ? 46 : 60
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 15,
        marginBottom: tight ? 14 : 20,
      }}
    >
      <View
        style={{
          width: side,
          height: side,
          borderRadius: side * 0.28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <Icon size={side / 2} color={theme.onPrimary} />
      </View>
      <PageName title={title} note={note} />
    </View>
  )
}

/** A page's name, and the few words under it. */
export function PageName({ title, note }: { title: string; note?: string }) {
  const theme = useTheme()
  return (
    <View>
      <S size={26} weight={600}>
        {title}
      </S>
      {note && (
        <S weight={600} color={theme.primary}>
          {note}
        </S>
      )}
    </View>
  )
}

/** The one big figure of a page. */
export const BIG = { size: 56, weight: 'figure', numberOfLines: 1 } as const

/** A few quiet words over a figure. */
export function Label({ style, children }: TProps) {
  const { muted } = useTheme()
  return (
    <S size={16.5} color={muted} style={style}>
      {children}
    </S>
  )
}

/** The action key of a page or a panel, with what touches it. */
export function ActionKey({
  name,
  icon: Icon,
  label,
}: {
  name: DemoTarget
  icon: LucideIcon
  label: string
}) {
  const theme = useTheme()
  return (
    <Spot
      name={name}
      style={{
        height: 56,
        borderRadius: 28,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: theme.primary,
      }}
    >
      <Icon size={20} color={theme.onPrimary} />
      <S weight={600} color={theme.onPrimary}>
        {label}
      </S>
    </Spot>
  )
}

/** An expense of the trip, in the envelope's colour. */
export const TripDisc = ({ icon }: { icon: string }) => (
  <Disc icon={categoryIcon(icon)} color={DEMO_ENVELOPE.color} size={36} />
)
