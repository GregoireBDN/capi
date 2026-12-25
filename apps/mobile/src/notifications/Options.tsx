import { isProjectedAccount } from '@capi/shared/forecast'
import { currentMonth } from '@capi/shared/calendar'
import {
  DELAY_DAYS,
  DELAY_LABEL,
  MIN_COUNTS,
  PERCENT_MAX,
  PERCENT_MIN,
  PERCENT_STEP,
  STALE_AFTER_CHOICES,
} from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { budgetMonthQuery } from '#/budget/queries'
import { Stepper } from '#/cars/Stepper'
import { Threshold } from '#/forecast/SettingsPage'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PillChoice } from '#/ui/PillChoice'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

type Change = (next: Partial<UpdateNotificationKindDto>) => void

/** A few muted words over an option. */
export function Label({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16} weight={600} color={theme.muted} accessibilityRole="header">
      {children}
    </T>
  )
}

/** A delay among a few, in days: « 7 j ». */
function Delay({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: readonly number[]
  value: number
  onChange: (days: number) => void
}) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <PillChoice
        label={label}
        options={choices.map((days) => ({ value: days, label: `${days} j` }))}
        value={value}
        onChange={onChange}
      />
    </View>
  )
}

/** One of the pills of a scope: solid blue while it is chosen. */
function Pill({
  name,
  on,
  onPress,
}: {
  name: string
  on: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic.choice()
        onPress()
      }}
      style={{
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        justifyContent: 'center',
        backgroundColor: on ? theme.primary : theme.track,
      }}
    >
      <T
        size={16.5}
        weight={500}
        color={on ? theme.onPrimary : theme.foreground}
        numberOfLines={1}
      >
        {name}
      </T>
    </Press>
  )
}

/**
 * The budget lines' categories or the accounts a notice watches, as pills:
 * « Toutes » / « Tous » while none is chosen.
 */
function Scope({
  scope,
  chosen,
  onChange,
}: {
  scope: 'categories' | 'accounts'
  chosen: readonly string[]
  onChange: (ids: string[]) => void
}) {
  const ofCategories = scope === 'categories'
  const budget = useQuery({
    ...budgetMonthQuery(currentMonth()),
    enabled: ofCategories,
  })
  const categories = useQuery({ ...categoriesQuery, enabled: ofCategories })
  const accounts = useQuery({ ...accountsQuery, enabled: !ofCategories })
  // The budget lines (what the notice watches), then any category chosen
  // earlier that has no line this month.
  const lines = (budget.data?.items ?? []).map((item) => ({
    id: item.categoryId,
    name: item.name,
  }))
  const options = ofCategories
    ? [
        ...lines,
        ...(categories.data ?? [])
          .filter(
            (c) => chosen.includes(c.id) && !lines.some((l) => l.id === c.id),
          )
          .map((c) => ({ id: c.id, name: c.name })),
      ]
    : (accounts.data ?? [])
        .filter(isProjectedAccount)
        .map((a) => ({ id: a.id, name: a.name }))
  if (options.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <Label>{ofCategories ? 'Catégories' : 'Comptes'}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill
          name={ofCategories ? 'Toutes' : 'Tous'}
          on={chosen.length === 0}
          onPress={() => onChange([])}
        />
        {options.map(({ id, name }) => (
          <Pill
            key={id}
            name={name}
            on={chosen.includes(id)}
            onPress={() =>
              onChange(
                chosen.includes(id)
                  ? chosen.filter((other) => other !== id)
                  : [...chosen, id],
              )
            }
          />
        ))}
      </View>
    </View>
  )
}

/**
 * A notification's own options in its panel (#724, #725): a delay, a
 * threshold in operations, in percent or in euros, the categories or the
 * accounts it watches. Each change is saved at once.
 */
export function KindOptions({
  setting,
  onChange,
}: {
  setting: NotificationKindSettingDto
  onChange: Change
}) {
  const delays = DELAY_DAYS[setting.kind]
  const percent = setting.thresholdPercent
  return (
    <>
      {setting.staleAfterDays !== null && (
        <Delay
          label="Après"
          choices={STALE_AFTER_CHOICES}
          value={setting.staleAfterDays}
          onChange={(days) =>
            onChange({
              staleAfterDays:
                days as UpdateNotificationKindDto['staleAfterDays'],
            })
          }
        />
      )}
      {setting.minCount !== null && (
        <View style={{ gap: 6 }}>
          <Label>À partir de</Label>
          <PillChoice
            label="À partir de"
            options={MIN_COUNTS.map((count) => ({
              value: count,
              label: count === 1 ? '1 opération' : `${count} opérations`,
            }))}
            value={setting.minCount}
            onChange={(minCount) =>
              onChange({
                minCount: minCount as UpdateNotificationKindDto['minCount'],
              })
            }
          />
        </View>
      )}
      {percent !== null && (
        <Stepper
          label="Prévenir à"
          value={`${percent} %`}
          unit=" du budget"
          less={percent > PERCENT_MIN ? `${percent - PERCENT_STEP} %` : null}
          more={percent < PERCENT_MAX ? `${percent + PERCENT_STEP} %` : null}
          onLess={() =>
            onChange({
              thresholdPercent: (percent -
                PERCENT_STEP) as UpdateNotificationKindDto['thresholdPercent'],
            })
          }
          onMore={() =>
            onChange({
              thresholdPercent: (percent +
                PERCENT_STEP) as UpdateNotificationKindDto['thresholdPercent'],
            })
          }
        />
      )}
      {setting.thresholdCents !== null && (
        <Threshold
          title="Seuil"
          cents={setting.thresholdCents}
          onChange={(thresholdCents) => onChange({ thresholdCents })}
        />
      )}
      {setting.delayDays !== null && delays && (
        <Delay
          label={DELAY_LABEL[setting.kind] ?? 'Délai'}
          choices={delays}
          value={setting.delayDays}
          onChange={(days) =>
            onChange({
              delayDays: days as UpdateNotificationKindDto['delayDays'],
            })
          }
        />
      )}
      {setting.scope !== null && (
        <Scope
          scope={setting.scope}
          chosen={setting.scopeIds}
          onChange={(scopeIds) => onChange({ scopeIds })}
        />
      )}
    </>
  )
}
