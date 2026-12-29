import DateTimePicker from '@react-native-community/datetimepicker'
import { CalendarOff, Check, Search } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import {
  CATEGORY_ICON_LABELS,
  searchIconNames,
} from '@capi/shared/category-icon-labels'
import { addMonthsTo } from '@capi/shared/envelopes'
import { formatCalendarDate } from '@capi/shared/money'
import { CATEGORY_PALETTE } from '@capi/shared/palette'
import type { CategoryDto } from '#/api/types.gen'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon, isCategoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

const BACK = 'Retour à l’enveloppe'
const SWATCH = 38
const TILE = 52

/** The envelope's colour: the charts' swatches, one ringed. */
export function Swatches({
  value,
  onChange,
}: {
  value: string | null
  onChange: (color: string) => void
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Couleur"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}
    >
      {CATEGORY_PALETTE.map(({ value: color, label }) => {
        const chosen = color === value
        return (
          <Press
            key={color}
            sink={0.9}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(color)
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2.5,
              borderColor: chosen ? color : 'transparent',
            }}
          >
            <View
              style={{
                width: SWATCH - 8,
                height: SWATCH - 8,
                borderRadius: SWATCH / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color,
              }}
            >
              {chosen && <Check size={16} color="#ffffff" strokeWidth={3} />}
            </View>
          </Press>
        )
      })}
    </View>
  )
}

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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {names.map((name) => {
          const chosen = name === value
          return (
            <Press
              key={name}
              sink={0.92}
              accessibilityLabel={CATEGORY_ICON_LABELS[name]}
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
    </>
  )
}

/** « Icône » (#1260): every icon; a tap sets the draft and goes back. */
export function IconPage({
  value,
  color,
  back = BACK,
  onBack,
  onPick,
}: {
  value: string
  color: string
  /** What ‹ says to VoiceOver. */
  back?: string
  onBack: () => void
  onPick: (icon: string) => void
}) {
  return (
    <DetailPage title="Icône" back={back} onBack={onBack}>
      <IconGrid
        value={value}
        color={color}
        onPick={(icon) => {
          onPick(icon)
          onBack()
        }}
      />
    </DetailPage>
  )
}

/** In how many months, as quick keys over the calendar. */
const AHEAD = [3, 6, 12] as const

/**
 * « Pour le »: the day the money must be there, on the iPhone's own
 * calendar, or none.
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
      {Platform.OS !== 'web' && (
        <Card style={{ padding: 8 }}>
          <DateTimePicker
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            locale="fr-FR"
            accentColor={theme.primary}
            themeVariant={theme.dark ? 'dark' : 'light'}
            minimumDate={toLocalDate(today)}
            value={toLocalDate(value ?? today)}
            onChange={(event, date) => {
              if (event.type === 'set' && date) onChange(fromLocalDate(date))
            }}
          />
        </Card>
      )}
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
