import DateTimePicker from '@react-native-community/datetimepicker'
import type { LucideIcon } from 'lucide-react-native'
import { Platform } from 'react-native'
import { WeekCard } from '#/ui/WeekCard'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import type { ChoiceLine } from '#/ui/Choices'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'

/** One among a list: an account, an envelope, what paid a dividend. */
export interface ListEntry {
  label: string
  choices: readonly ChoiceLine<string>[]
  /** null: nothing is chosen yet. */
  value: string | null
  /** What names no choice, and what the field asks for then. */
  none?: { value: string | null; hint: string; icon?: LucideIcon }
  onChange: (value: string) => void
}

/** The list a `ChoiceField` opens; a choice goes back. */
export function ListPage({
  label,
  choices,
  value,
  onChange,
  onBack,
}: ListEntry & { onBack: () => void }) {
  return (
    <PanelPage title={label} back={backTo(onBack)}>
      <Card style={{ padding: 6 }}>
        <ChoiceRows
          options={choices}
          value={value}
          onChange={(next) => {
            onChange(next)
            onBack()
          }}
        />
      </Card>
    </PanelPage>
  )
}

/**
 * The day a `ChoiceField` opens: the iPhone's own calendar, never past today;
 * a week at a glance elsewhere.
 */
export function DayPage({
  title,
  picked,
  today,
  onPick,
  onBack,
}: {
  title: string
  picked: string
  today: string
  onPick: (day: string) => void
  onBack: () => void
}) {
  const theme = useTheme()
  return (
    <PanelPage title={title} back={backTo(onBack)}>
      {Platform.OS === 'ios' ? (
        <Card style={{ padding: 8 }}>
          <DateTimePicker
            mode="date"
            display="inline"
            locale="fr-FR"
            accentColor={theme.primary}
            themeVariant={theme.dark ? 'dark' : 'light'}
            value={toLocalDate(picked)}
            maximumDate={toLocalDate(today)}
            onChange={(event, date) => {
              if (event.type === 'set' && date) onPick(fromLocalDate(date))
            }}
          />
        </Card>
      ) : (
        <WeekCard value={picked} today={today} onChange={onPick} />
      )}
    </PanelPage>
  )
}
