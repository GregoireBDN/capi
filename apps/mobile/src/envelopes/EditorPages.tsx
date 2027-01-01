import { CalendarOff, Check, Search } from 'lucide-react-native'
import { useDeferredValue, useState } from 'react'
import { View } from 'react-native'
import {
  CATEGORY_ICON_LABELS,
  searchIconNames,
} from '@capi/shared/category-icon-labels'
import {
  FLAG_NAMES,
  FLAG_SEARCH,
  flagIcon,
  flagOf,
  flagSections,
  ICON_TABS,
} from '@capi/shared/flags'
import type { IconTab } from '@capi/shared/flags'
import { addMonthsTo } from '@capi/shared/envelopes'
import { formatCalendarDate } from '@capi/shared/money'
import type { CategoryDto } from '#/api/types.gen'
import { DayCard } from '#/ui/DayGrid'
import { haptic } from '#/lib/haptics'
import { categoryIcon, isCategoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { Segments } from '#/ui/Segments'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

const BACK = 'Retour à l’enveloppe'
const TILE = 52

/** Every icon, narrowed by a search; the chosen one ringed. */
export function IconGrid({
  value,
  color,
  onPick,
}: {
  value: string
  color: string
  onPick: (icon: string) => void
}) {
  const [query, setQuery] = useState('')
  const names = searchIconNames(query).filter(isCategoryIcon)
  return (
    <>
      <TextField
        icon={Search}
        label="Chercher une icône"
        value={query}
        onChange={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <Marks
        names={names}
        labelOf={(name) => CATEGORY_ICON_LABELS[name]}
        value={value}
        color={color}
        onPick={onPick}
      />
    </>
  )
}

/** Marks to tap, the chosen one ringed. */
function Marks<TName extends string>({
  names,
  labelOf,
  value,
  color,
  onPick,
}: {
  names: readonly TName[]
  labelOf: (name: TName) => string
  value: string
  color: string
  onPick: (icon: TName) => void
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {names.map((name) => {
        const chosen = name === value
        return (
          <Press
            key={name}
            sink={0.92}
            accessibilityLabel={labelOf(name)}
            accessibilityState={{ selected: chosen }}
            onPress={() => {
              haptic.choice()
              onPick(name)
            }}
            style={{
              width: TILE,
              height: TILE,
              borderRadius: TILE / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2.5,
              borderColor: chosen ? color : 'transparent',
            }}
          >
            <Disc icon={categoryIcon(name)} color={color} size={40} />
          </Press>
        )
      })}
    </View>
  )
}

/** Every country's flag, the usual ones first, narrowed by a search. */
function FlagGrid({
  value,
  onPick,
}: {
  value: string
  onPick: (icon: string) => void
}) {
  const theme = useTheme()
  const [query, setQuery] = useState('')
  const found = flagSections(query).filter(({ codes }) => codes.length > 0)
  // Over two hundred drawings: the usual ones show at once, the rest follow.
  const sections = useDeferredValue(found, found.slice(0, 1))
  return (
    <>
      <TextField
        icon={Search}
        label={FLAG_SEARCH.label}
        value={query}
        onChange={setQuery}
        autoCorrect={false}
        returnKeyType="search"
      />
      {sections.map(({ title, codes }) => (
        <View key={title} style={{ gap: 10 }}>
          <SectionTitle>{title}</SectionTitle>
          <Marks
            names={codes.map(flagIcon)}
            labelOf={(icon) => FLAG_NAMES[flagOf(icon) ?? 'fr']}
            value={value}
            color={theme.primary}
            onPick={onPick}
          />
        </View>
      ))}
      {found.length === 0 && (
        <T size={16.5} color={theme.muted}>
          {FLAG_SEARCH.empty} pour « {query.trim()} ».
        </T>
      )}
    </>
  )
}

/** An envelope's icons, or the flags of a trip. */
export function IconOrFlagGrid({
  first,
  ...grid
}: {
  /** The list shown first when no flag is chosen. */
  first: IconTab
  value: string
  color: string
  onPick: (icon: string) => void
}) {
  const [tab, setTab] = useState<IconTab>(flagOf(grid.value) ? 'flags' : first)
  return (
    <>
      <Segments
        label="Icône ou drapeau"
        options={ICON_TABS}
        value={tab}
        onChange={setTab}
      />
      {tab === 'flags' ? (
        <FlagGrid value={grid.value} onPick={grid.onPick} />
      ) : (
        <IconGrid {...grid} />
      )}
    </>
  )
}

/** « Icône » (#1260): every icon; a tap sets the draft and goes back. */
export function IconPage({
  value,
  color,
  back = BACK,
  flags = false,
  onBack,
  onPick,
}: {
  value: string
  color: string
  /** What ‹ says to VoiceOver. */
  back?: string
  /** An envelope's may be a country's flag. */
  flags?: boolean
  onBack: () => void
  onPick: (icon: string) => void
}) {
  const pick = (icon: string) => {
    onPick(icon)
    onBack()
  }
  return (
    <DetailPage title="Icône" back={back} onBack={onBack}>
      {flags ? (
        <IconOrFlagGrid
          first="icons"
          value={value}
          color={color}
          onPick={pick}
        />
      ) : (
        <IconGrid value={value} color={color} onPick={pick} />
      )}
    </DetailPage>
  )
}

/** In how many months, as quick keys over the calendar. */
const AHEAD = [3, 6, 12] as const

/**
 * « Pour le »: the day the money must be there, on
 * the calendar, or none.
 */
export function DuePage({
  value,
  today,
  onBack,
  onChange,
}: {
  value: string | null
  today: string
  onBack: () => void
  onChange: (day: string | null) => void
}) {
  const theme = useTheme()
  return (
    <DetailPage title="Pour le" back={BACK} onBack={onBack}>
      <T size={30} weight={700} color={value ? theme.foreground : theme.muted}>
        {value ? formatCalendarDate(value) : 'Sans échéance'}
      </T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {AHEAD.map((months) => (
          <View key={months} style={{ flex: 1 }}>
            <Button
              kind="quiet"
              label={months === 12 ? '1 an' : `${months} mois`}
              onPress={() => {
                haptic.choice()
                onChange(addMonthsTo(today, months))
              }}
            />
          </View>
        ))}
      </View>
      <DayCard
        key={value}
        value={value ?? ''}
        today={today}
        min={today}
        onPick={onChange}
      />
      <Button
        kind="quiet"
        icon={CalendarOff}
        label="Sans échéance"
        disabled={value === null}
        onPress={() => {
          haptic.choice()
          onChange(null)
          onBack()
        }}
      />
    </DetailPage>
  )
}

/**
 * « Paie pour »: the expense categories whose spending the envelope pays,
 * ticked; an archived one stays only while it is ticked.
 */
export function PaysPage({
  categories,
  value,
  onBack,
  onChange,
}: {
  categories: readonly CategoryDto[]
  value: readonly string[]
  onBack: () => void
  onChange: (categoryIds: string[]) => void
}) {
  const theme = useTheme()
  const offered = categories.filter(
    (category) =>
      category.kind === 'expense' &&
      (category.archivedAt === null || value.includes(category.id)),
  )
  return (
    <DetailPage title="Paie pour" back={BACK} onBack={onBack}>
      <Card style={{ padding: 6, gap: 3 }}>
        {offered.map((category) => {
          const ticked = value.includes(category.id)
          return (
            <Press
              key={category.id}
              sink={0.98}
              accessibilityRole="checkbox"
              accessibilityLabel={category.name}
              accessibilityState={{ checked: ticked }}
              onPress={() => {
                haptic.choice()
                onChange(
                  ticked
                    ? value.filter((id) => id !== category.id)
                    : [...value, category.id],
                )
              }}
              style={{
                minHeight: 54,
                gap: 13,
                paddingHorizontal: 9,
                paddingVertical: 7,
                borderRadius: 20,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Disc
                icon={categoryIcon(category.icon)}
                color={category.color ?? theme.muted}
                solid={ticked}
              />
              <T
                size={18}
                weight={ticked ? 600 : 400}
                numberOfLines={2}
                style={{ flex: 1 }}
              >
                {category.name}
              </T>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: ticked ? 0 : 2,
                  borderColor: theme.muted,
                  backgroundColor: ticked ? theme.primary : 'transparent',
                }}
              >
                {ticked && (
                  <Check size={16} color={theme.onPrimary} strokeWidth={3} />
                )}
              </View>
            </Press>
          )
        })}
      </Card>
    </DetailPage>
  )
}
