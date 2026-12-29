import { chosenDay } from '@capi/shared/panel-facts'
import type { PanelFact } from '@capi/shared/panel-facts'
import { CalendarDays, Check } from 'lucide-react-native'
import { useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { Keyboard, ScrollView, View } from 'react-native'
import { Refused } from '#/ui/PanelParts'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { KeyboardDock, SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { ChoiceField } from './ChoiceField'
import { DayPage, ListPage } from './ChoicePages'
import type { ListEntry } from './ChoicePages'
import { MoneyCard } from './MoneyCard'
import type { MoneyBadge } from './MoneyCard'
import { MoneyFigure } from './MoneyFigure'
import type { TypedAmount } from './MoneyFigure'

const DAY = 'Jour'

interface DayEntry {
  /** « Versé jusqu’au », « Reçu le ». `DAY` by default. */
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (day: string) => void
}

interface MoneyFormProps {
  badge: MoneyBadge
  /** What the amount is about: the account, the security. */
  name: string
  /** « Nouvelle valeur », « Prix d’une part ». */
  gesture: string
  facts?: readonly PanelFact[]
  amount: TypedAmount
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  list?: ListEntry
  /** Today in Europe/Paris: the latest day offered. */
  today: string
  /** Opened from a list: ‹ turns back to it. */
  onBack?: () => void
  /** The keys at the foot. */
  save: Omit<ComponentProps<typeof SaveDock>, 'above'>
  /** Why the save failed, over the keys. */
  refusal: string | null
  /** The few fields only one of them has, under the others. */
  more?: ReactNode
  /** Where a panel of several pages puts the form, and its keys. */
  children?: (page: ReactNode, dock: ReactNode) => ReactNode
}

/**
 * « Un montant, une date » (#1279) on the model of every money panel (#1631):
 * the `MoneyCard` with the amount, then a field for the day (never in the
 * future) and one for a `list`, each turning to its page of the same panel.
 * The web's `AmountDateSheet`.
 */
export function MoneyForm({
  day,
  list,
  save,
  refusal,
  children,
  ...form
}: MoneyFormProps) {
  /** The page beside the form: drawn still while the form slides back. */
  const [beside, setBeside] = useState<'day' | 'list' | null>(null)
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState(day?.value ?? form.today)
  const open = (page: 'day' | 'list') => {
    Keyboard.dismiss()
    if (day) setPicked(day.value)
    setBeside(page)
    setStep(1)
  }
  const back = () => setStep(0)

  const page = (
    <PanelPages step={step} onStep={setStep} locked>
      {[
        <FormPage
          key="form"
          {...form}
          day={day}
          list={list}
          foot={save.onDelete ? 250 : 190}
          onOpen={open}
        />,
        <BesidePage
          key="beside"
          which={beside}
          day={day && { title: day.label ?? DAY, picked, onPick: setPicked }}
          list={list}
          today={form.today}
          onBack={back}
        />,
      ]}
    </PanelPages>
  )
  let dock: ReactNode = null
  if (step === 0)
    dock = <SaveDock {...save} above={<Refused text={refusal} />} />
  else if (beside === 'day')
    dock = (
      <KeyboardDock>
        {/* A month turned on the calendar moves the day too: only this key
            chooses it. */}
        <Button
          icon={Check}
          label="Choisir"
          onPress={() => {
            haptic.choice()
            day?.onChange(picked)
            back()
          }}
        />
      </KeyboardDock>
    )
  if (children) return children(page, dock)
  return (
    <View style={{ flex: 1 }}>
      {page}
      {dock}
    </View>
  )
}

/** The card with its amount, then what can be chosen, a field each. */
function FormPage({
  amount,
  day,
  list,
  today,
  more,
  foot,
  onOpen,
  ...card
}: Omit<MoneyFormProps, 'save' | 'refusal' | 'children'> & {
  /** Room left under the last field, over the keys. */
  foot: number
  onOpen: (page: 'day' | 'list') => void
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 18,
        paddingTop: 24,
        paddingBottom: foot,
        gap: 18,
      }}
    >
      <MoneyCard {...card} error={amount.error}>
        <MoneyFigure {...amount} />
      </MoneyCard>
      {day && (
        <ChoiceField
          label={day.label ?? DAY}
          icon={CalendarDays}
          value={chosenDay(day.value, today)}
          onOpen={() => onOpen('day')}
        />
      )}
      {list && <ListField list={list} onOpen={() => onOpen('list')} />}
      {more}
    </ScrollView>
  )
}

function ListField({ list, onOpen }: { list: ListEntry; onOpen: () => void }) {
  const chosen = list.choices.find(({ value }) => value === list.value)
  const none = list.none?.value === list.value ? list.none : undefined
  return (
    <ChoiceField
      label={list.label}
      icon={chosen?.icon}
      letters={chosen?.letters}
      color={chosen?.color}
      value={none?.hint ?? chosen?.label ?? 'Choisir'}
      hint={none !== undefined}
      onOpen={onOpen}
    />
  )
}

function BesidePage({
  which,
  day,
  list,
  today,
  onBack,
}: {
  which: 'day' | 'list' | null
  day?: { title: string; picked: string; onPick: (day: string) => void }
  list?: ListEntry
  today: string
  onBack: () => void
}) {
  if (which === 'day' && day)
    return <DayPage {...day} today={today} onBack={onBack} />
  if (which === 'list' && list) return <ListPage {...list} onBack={onBack} />
  return null
}
