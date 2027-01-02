import type { LucideIcon } from 'lucide-react-native'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import type { ChoiceLine } from '#/ui/Choices'
import { DayCard } from '#/ui/DayGrid'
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

/** The day a `ChoiceField` opens: the calendar, never past today, or `max`. */
export function DayPage({
  title,
  picked,
  today,
  max = today,
  onPick,
  onBack,
}: {
  title: string
  picked: string
  today: string
  max?: string
  onPick: (day: string) => void
  onBack: () => void
}) {
  return (
    <PanelPage title={title} back={backTo(onBack)}>
      <DayCard value={picked} today={today} max={max} onPick={onPick} />
    </PanelPage>
  )
}
