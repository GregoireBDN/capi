import {
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  PiggyBank,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { currentMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { monthAnswer } from '@capi/shared/month-answer'
import type { MonthPart } from '@capi/shared/month-answer'
import { periodPill } from '@capi/shared/period'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { mix, textOn, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { BigFigure, FigurePill } from '#/ui/BigFigure'
import { T, TIGHT_TEXT } from '#/ui/T'

/**
 * The month's answer (#1900, the owner, 2027-01-01: « comme Abonnements »):
 * what was set aside out of the income as the page's big figure, and one
 * thick bar, what was spent pale and what was kept in full blue. Read from
 * the report, so a closed month shows its frozen figures.
 */
export function MonthTop({
  report,
  period,
  state,
  children,
}: {
  report: MonthReportDto
  period: MonthPeriodDto
  /** Level with the label: « Clôturé » once it is. */
  state: ReactNode
  /** Under the bar: the month's question to an assistant. */
  children?: ReactNode
}) {
  const { label, value, beside, parts } = monthAnswer(report)
  const pill = periodPill(period, currentMonth())
  return (
    <BigFigure
      label={label}
      labelEnd={state}
      value={value}
      beside={beside}
      pill={pill && <FigurePill fill={pill.fill}>{pill.text}</FigurePill>}
    >
      {parts.length > 0 && <MonthBar parts={parts} />}
      {children}
    </BigFigure>
  )
}

const ICONS: Record<MonthPart['key'], LucideIcon> = {
  spent: ArrowUpRight,
  earned: ArrowDownLeft,
  saved: PiggyBank,
  taken: PiggyBank,
}

/** Two blues; amber, never red, for what came from the savings. */
function lookOf(key: MonthPart['key'], theme: Theme) {
  if (key === 'spent' || key === 'earned')
    return {
      fill: mix(theme.primary, theme.background, 0.25),
      ink: theme.foreground,
    }
  const fill = key === 'saved' ? theme.primary : theme.over
  return { fill, ink: textOn(fill, theme) }
}

const HEIGHT = 52
const GAP = 4
/** The bar's own round ends, softer between two parts. */
const END = 18
const INNER = 12
const TEXT = 17
const PADDING = 15
/** Around an amount: its icon and the padding. */
const AROUND = 2 * PADDING + 24
/** A character's width at most, in em. */
const CHARACTER = 0.55
/** The page's margins. */
const PAGE = 48

/** Abonnements' thick bar (#1878), cut in two. The web's is in `MonthTop`. */
function MonthBar({ parts }: { parts: readonly MonthPart[] }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const roomOf = (text: string) => text.length * TEXT * CHARACTER + AROUND
  const asked = parts.reduce(
    (sum, { cents }) => sum + roomOf(formatWholeEuros(cents)),
    0,
  )
  // Smaller only when the amounts do not all hold, on a narrow phone.
  const shrink = Math.min(1, (width - PAGE - GAP) / asked)
  return (
    <View style={{ height: HEIGHT, flexDirection: 'row', gap: GAP }}>
      {parts.map(({ key, cents, label }, index) => {
        const Icon = ICONS[key]
        const amount = formatWholeEuros(cents)
        const { fill, ink } = lookOf(key, theme)
        const left = index === 0 ? END : INNER
        const right = index === parts.length - 1 ? END : INNER
        return (
          <View
            key={key}
            accessible
            accessibilityLabel={`${label} ${amount}`}
            style={{
              flexGrow: cents,
              flexBasis: 0,
              minWidth: roomOf(amount) * shrink,
              gap: 6 * shrink,
              paddingHorizontal: PADDING * shrink,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: index === 0 ? 'flex-start' : 'center',
              borderTopLeftRadius: left,
              borderBottomLeftRadius: left,
              borderTopRightRadius: right,
              borderBottomRightRadius: right,
              backgroundColor: fill,
            }}
          >
            <Icon size={19 * shrink} color={ink} strokeWidth={2.2} />
            <T
              size={TEXT * shrink}
              weight={600}
              tabular
              color={ink}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {amount}
            </T>
          </View>
        )
      })}
    </View>
  )
}

/** A few words level with the label, which open nothing: « Clôturé ». */
export function StatePill({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        height: 32,
        gap: 5,
        paddingHorizontal: 12,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <Lock size={15} color={theme.primary} strokeWidth={2.6} />
      <T size={16} weight={600} color={theme.primary} allowFontScaling={false}>
        {children}
      </T>
    </View>
  )
}
