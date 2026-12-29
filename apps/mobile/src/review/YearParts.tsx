import { useContext } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Landmark,
  Repeat,
  Shapes,
  Target,
  TrendingUp,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import {
  increaseNote,
  savedMonth,
  savedRingTotal,
  yearCompared,
  yearGap,
  yearTiles,
} from '@capi/shared/year-review'
import type { YearTile } from '@capi/shared/year-review'
import type { YearCategoryDto, YearReviewDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { InHeader, TurnLine } from '#/ui/TurnLine'
import { YearCalendar } from '#/ui/YearCalendar'
import { GapBars } from './GapBars'
import { openPage, switchReview } from './open'

/** ‹ Année 2026 ›: its name opens the months' picker. */
export function YearBar({
  year,
  min,
  max,
  onChange,
  onOpen,
}: {
  year: number
  min: number
  max: number
  onChange: (year: number) => void
  onOpen: () => void
}) {
  const turn = (by: number) => {
    haptic.key()
    onChange(year + by)
  }
  // In a page's header: one small line under its title.
  if (useContext(InHeader))
    return (
      <TurnLine
        name={`Année ${year}`}
        label={`Année ${year}, choisir un mois`}
        onOpen={onOpen}
        before={{
          label: 'Année précédente',
          disabled: year <= min,
          onPress: () => turn(-1),
        }}
        after={{
          label: 'Année suivante',
          disabled: year >= max,
          onPress: () => turn(1),
        }}
      />
    )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <RoundKey
        kind="band"
        label="Année précédente"
        icon={ChevronLeft}
        disabled={year <= min}
        onPress={() => turn(-1)}
      />
      <Press
        sink={0.97}
        accessibilityLabel={`Année ${year}, choisir un mois`}
        onPress={onOpen}
        style={{
          flex: 1,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T
          size={22}
          weight={600}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {`Année ${year}`}
        </T>
      </Press>
      <RoundKey
        kind="band"
        label="Année suivante"
        icon={ChevronRight}
        disabled={year >= max}
        onPress={() => turn(1)}
      />
    </View>
  )
}

/**
 * The year's answer like the month's: money in and out as two bars, what
 * the gap leaves at the end, then how far the data goes and the year before
 * in one muted line. No big figure.
 */
export function YearTop({ data }: { data: YearReviewDto }) {
  const theme = useTheme()
  return (
    <View accessibilityLabel="L’année en bref" style={{ gap: 10 }}>
      <GapBars {...yearGap(data.totals)} />
      <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
        {yearCompared(data)}
      </T>
    </View>
  )
}

/**
 * « Mois par mois » (#1272): each month's ring filled by what it kept, blue,
 * or by what it overspent, orange with its « − »; a tap opens its « Bilan
 * du mois ». The month still running carries the calendar's dot.
 */
export function SavedByMonth({ data }: { data: YearReviewDto }) {
  const theme = useTheme()
  return (
    <View style={{ gap: 14 }}>
      <SectionTitle>Mois par mois</SectionTitle>
      <YearCalendar
        ringTotal={savedRingTotal(data.months)}
        months={data.months.map((month) => {
          const saved = savedMonth(month)
          if (saved.empty)
            return { month: month.month, label: saved.label, empty: true }
          return {
            month: month.month,
            label: saved.label,
            amount: saved.amount,
            current: saved.current,
            ring: [
              {
                value: saved.value,
                color: saved.overspent ? theme.expense : theme.savings,
              },
            ],
            onPress: () => switchReview(`/month-review?month=${month.month}`),
          }
        })}
      />
    </View>
  )
}

const iconOf = (category: YearCategoryDto) =>
  category.categoryId ? categoryIcon(category.icon) : CircleHelp

/** One card per category that cost the most, its bar under its name. */
export function YearCategories({ data }: { data: YearReviewDto }) {
  const theme = useTheme()
  if (data.categories.length === 0) return null
  const max = data.categories[0].spentCents
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Ce qui a coûté le plus</SectionTitle>
      {data.categories.map((category) => (
        <Row
          key={category.categoryId ?? 'none'}
          card
          leading={<Disc icon={iconOf(category)} color={category.color} />}
          title={category.name ?? 'Sans catégorie'}
          amount={formatWholeEuros(category.spentCents)}
          meter={
            <Meter
              value={category.spentCents}
              max={max}
              color={category.color ?? theme.chartOther}
            />
          }
        />
      ))}
      {data.otherCents > 0 && (
        <Row
          card
          leading={<Disc icon={Shapes} color={theme.chartOther} />}
          title="Autres"
          amount={formatWholeEuros(data.otherCents)}
        />
      )}
    </View>
  )
}

/** The category that grew the most: its own card, the rise beside it. */
export function Increase({ data }: { data: YearReviewDto }) {
  const theme = useTheme()
  const category = data.biggestIncrease
  if (!category) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Le plus en hausse</SectionTitle>
      <Row
        card
        leading={<Disc icon={iconOf(category)} color={category.color} />}
        title={category.name ?? 'Sans catégorie'}
        subtitle={increaseNote(category, data.period)}
        amount={
          <View style={{ gap: 4, flexDirection: 'row', alignItems: 'center' }}>
            <TrendingUp size={17} color={theme.bad} />
            <T weight={600} tabular color={theme.bad}>
              {formatSignedWholeEuros(category.deltaCents)}
            </T>
          </View>
        }
        note={formatWholeEuros(category.spentCents)}
      />
    </View>
  )
}

const TILES: Record<
  YearTile['key'],
  {
    icon: LucideIcon
    tone: (theme: Theme) => string
    to: '/net-worth' | '/subscriptions' | '/reserves'
  }
> = {
  'net-worth': {
    icon: Landmark,
    tone: (theme) => theme.savings,
    to: '/net-worth',
  },
  recurring: {
    icon: Repeat,
    tone: (theme) => theme.chart5,
    to: '/subscriptions',
  },
  envelopes: {
    icon: Target,
    tone: (theme) => theme.chart1,
    to: '/reserves',
  },
}

/** « Et aussi »: one card per figure that has its own page. */
export function YearTiles({ data }: { data: YearReviewDto }) {
  const theme = useTheme()
  const isOn = useModules()
  const tiles = yearTiles(data, isOn('envelopes'))
  if (tiles.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Et aussi</SectionTitle>
      {tiles.map((tile) => {
        const { icon, tone, to } = TILES[tile.key]
        return (
          <Row
            key={tile.key}
            card
            leading={<Disc icon={icon} color={tone(theme)} size={40} />}
            title={tile.label}
            amount={tile.value}
            subtitle={tile.tone ? undefined : tile.note}
            note={
              tile.tone ? (
                <T size={16.5} weight={600} tabular color={theme[tile.tone]}>
                  {tile.note}
                </T>
              ) : undefined
            }
            onPress={() => openPage(to)}
          />
        )
      })}
    </View>
  )
}
