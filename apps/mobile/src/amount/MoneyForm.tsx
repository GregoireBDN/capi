import { factsWithin, overLimit, takeMost } from '@capi/shared/amount-shortcut'
import type { AmountLimit } from '@capi/shared/amount-shortcut'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { chosenDay } from '@capi/shared/panel-facts'
import type { PanelFact } from '@capi/shared/panel-facts'
import { CalendarDays, Check } from 'lucide-react-native'
import { useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { Keyboard, View } from 'react-native'
import { Refused } from '#/ui/PanelParts'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { KeyboardDock, SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { ChoiceField } from './ChoiceField'
import { DayPage, ListPage } from './ChoicePages'
import type { ListEntry } from './ChoicePages'
import type { MoneyBadge, MoneyWalk } from './MoneyBadge'
import { MoneyCard } from './MoneyCard'
import { MoneyFigure } from './MoneyFigure'
import type { TypedAmount } from './MoneyFigure'
import { MoneyPage } from './MoneyPage'
import { WithShortcut } from './WithShortcut'

const DAY = 'Jour'

interface DayEntry {
  /** « Versé jusqu’au », « Reçu le ». `DAY` by default. */
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (day: string) => void
  /** Today in Europe/Paris: the latest day offered, without a `max`. */
  today: string
  /** A later last day: a rate can be known before it applies. */
  max?: string
}

/** The page beside the form: the day's, or a list's by its place. */
type Beside = 'day' | number

interface MoneyFormProps {
  badge: MoneyBadge
  /** Several amounts, one after the other in the same panel (#1635). */
  walk?: MoneyWalk
  /** What the amount is about: the account, the security, the envelope. */
  name: string
  /** « Nouvelle valeur », when the key does not say it. */
  gesture?: string
  facts?: readonly PanelFact[]
  amount: Omit<TypedAmount, 'error'> & {
    /** What is wrong, in the last fact's place. */
    error?: string
    /**
     * « Prendre le maximum : 900 € » under the figure; past it, the card says
     * « Au plus sur Livret A 900 € ».
     */
    most?: AmountLimit
  }
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  lists?: readonly ListEntry[]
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
 * The panel that takes one amount, on the model of every money panel (#1631):
 * the `MoneyCard` with the amount, then a field for the day (never in the
 * future) and one for each of `lists`, each turning to its page of the same
 * panel. The web's `MoneySheet`.
 */
export function MoneyForm({
  day,
  lists = [],
  save,
  refusal,
  children,
  ...form
}: MoneyFormProps) {
  /** The page beside the form: drawn still while the form slides back. */
  const [beside, setBeside] = useState<Beside | null>(null)
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState(day?.value ?? '')
  const open = (page: Beside) => {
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
          lists={lists}
          foot={save.onDelete ? 250 : 190}
          onOpen={open}
        />,
        <BesidePage
          key="beside"
          which={beside}
          day={
            day && {
              title: day.label ?? DAY,
              today: day.today,
              max: day.max,
              picked,
              onPick: setPicked,
            }
          }
          lists={lists}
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
  facts = [],
  day,
  lists = [],
  more,
  foot,
  onOpen,
  ...card
}: Omit<MoneyFormProps, 'save' | 'refusal' | 'children'> & {
  /** Room left under the last field, over the keys. */
  foot: number
  onOpen: (page: Beside) => void
}) {
  const { most, ...figure } = amount
  const cents = most ? parseEurosToCents(amount.value) : null
  return (
    <MoneyPage foot={foot}>
      <MoneyCard
        {...card}
        overdrawn={amount.onTurn !== undefined && amount.sign === 'out'}
        facts={factsWithin(facts, cents, most)}
        error={amount.error}
      >
        <WithShortcut
          shortcut={most ? takeMost(most, cents) : null}
          onPress={(all) => amount.onChange(centsToInput(all))}
        >
          <MoneyFigure
            {...figure}
            turn={card.walk?.current}
            error={amount.error ?? overLimit(cents, most)}
          />
        </WithShortcut>
      </MoneyCard>
      {day && (
        <ChoiceField
          label={day.label ?? DAY}
          icon={CalendarDays}
          value={chosenDay(day.value, day.today)}
          onOpen={() => onOpen('day')}
        />
      )}
      {lists.map((list, index) => (
        <ListField key={list.label} list={list} onOpen={() => onOpen(index)} />
      ))}
      {more}
    </MoneyPage>
  )
}

function ListField({ list, onOpen }: { list: ListEntry; onOpen: () => void }) {
  const chosen = list.choices.find(({ value }) => value === list.value)
  const none = list.none?.value === list.value ? list.none : undefined
  return (
    <ChoiceField
      label={list.label}
      icon={chosen?.icon ?? none?.icon}
      letters={chosen?.letters}
      color={chosen?.color}
      solid={chosen?.solid}
      value={none?.hint ?? chosen?.label ?? 'Choisir'}
      note={none ? undefined : chosen?.note}
      hint={none !== undefined}
      onOpen={onOpen}
    />
  )
}

function BesidePage({
  which,
  day,
  lists,
  onBack,
}: {
  which: Beside | null
  day?: Omit<ComponentProps<typeof DayPage>, 'onBack'>
  lists: readonly ListEntry[]
  onBack: () => void
}) {
  if (which === 'day' && day) return <DayPage {...day} onBack={onBack} />
  const list = typeof which === 'number' ? lists[which] : undefined
  return list ? <ListPage {...list} onBack={onBack} /> : null
}
