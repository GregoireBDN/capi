import { CalendarIcon } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { IconDisc } from '@capi/ui'
import { factsWithin, overLimit, takeMost } from '@capi/shared/amount-shortcut'
import type { AmountSign } from '@capi/shared/amounts'
import type { AmountLimit } from '@capi/shared/amount-shortcut'
import {
  centsToInput,
  LARGE_AMOUNT_CENTS,
  parseEurosToCents,
} from '@capi/shared/amounts'
import { chosenDay } from '@capi/shared/panel-facts'
import type { PanelFact } from '@capi/shared/panel-facts'
import type { StepKeys } from '@capi/shared/step-keys'
import { BigAmountField } from '#/components/amount'
import { DayCalendar } from '#/components/dates'
import { ChoiceList } from '#/components/shared'
import type { Choice } from '#/components/shared'
import { WithShortcut } from './amount-shortcut'
import { ChoiceField } from './choice-field'
import { HalfFormSheet } from './half-form-sheet'
import type { HalfSheetPage } from './half-form-sheet'
import type { MoneyBadge, MoneyWalk } from './money-badge'
import { MoneyCard } from './money-card'

interface AmountEntry {
  /**
   * `euros` (never below zero), `signed` (− / + before it: an overdraft) or
   * `price` (more than two decimals, kept as exact text). `euros` by default.
   */
  kind?: 'euros' | 'signed' | 'price'
  /** What the figure is, for screen readers. */
  label: string
  /** The text as typed: the caller reads it into cents or a decimal. */
  value: string
  onChange: (value: string) => void
  error?: string
  /** What the panel does with it, before the figure: added, taken. */
  before?: '+' | '−'
  /** A rate (#2001): « % », its own limit, − and + against it. */
  rate?: { maxCents: number; step: StepKeys }
  /**
   * « Prendre le maximum : 900 € » under the figure; past it, the card says
   * « Au plus sur Livret A 900 € ».
   */
  most?: AmountLimit
}

interface DayEntry {
  /** What the day is: « Versé jusqu’au », « Reçu le ». « Jour » by default. */
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (value: string) => void
  /** Today in Europe/Paris: the latest day offered, without a `max`. */
  today: string
  /** A later last day: a rate can be known before it applies. */
  max?: string
}

/** One among a list: an account, an envelope, what paid a dividend. */
interface ListEntry {
  label: string
  choices: readonly Choice[]
  /** null: nothing is chosen yet. */
  value: string | null
  /** What names no choice, and what the field asks for then. */
  none?: { id: string | null; hint: string; icon?: ReactNode }
  onChange: (value: string) => void
}

/** « -1200 », and « - » alone before its first digit. */
function signOf(value: string): { sign: AmountSign; text: string } {
  return value.startsWith('-')
    ? { sign: 'out', text: value.slice(1) }
    : { sign: 'in', text: value }
}

function AmountInput({
  id,
  kind = 'euros',
  label,
  value,
  onChange,
  error,
  before,
  rate,
}: Omit<AmountEntry, 'most' | 'error'> & {
  id: string
  error: string | boolean | undefined
}) {
  const shared = {
    id,
    label,
    error,
    before,
    maxCents: rate?.maxCents ?? LARGE_AMOUNT_CENTS,
  }
  if (kind === 'signed') {
    const { sign, text } = signOf(value)
    const turn = (typed: string, to: AmountSign) =>
      onChange(to === 'out' ? `-${typed}` : typed)
    return (
      <BigAmountField
        {...shared}
        value={text}
        sign={sign}
        onValueChange={(typed, typedSign) => turn(typed, typedSign ?? sign)}
        onSignChange={(to) => turn(text, to)}
      />
    )
  }
  return (
    <BigAmountField
      {...shared}
      // A price is not an amount (#326): its decimals are kept as typed.
      exact={kind === 'price'}
      unit={rate ? '%' : '€'}
      step={rate?.step}
      value={value}
      onValueChange={(typed) => onChange(typed)}
    />
  )
}

function dayError(day: DayEntry | undefined) {
  if (!day) return undefined
  if (day.value === '') return 'Indiquez une date'
  if (day.value > (day.max ?? day.today))
    return 'La date ne peut pas être dans le futur'
  return undefined
}

/**
 * From one amount of a walk to the next, the field takes the cursor: one types
 * on at once, and a phone keeps its keyboard. Not when the panel opens.
 */
function useFocusOnTurn(fieldId: string, open: boolean, current?: number) {
  const last = useRef({ open, current })
  useLayoutEffect(() => {
    const before = last.current
    last.current = { open, current }
    if (open && before.open && before.current !== current)
      document.getElementById(fieldId)?.focus()
  }, [fieldId, open, current])
}

/**
 * The half panel that takes one amount, on the model of every money panel
 * (#1631): the `MoneyCard` with the amount, then a field for the `day` (never
 * in the future) and one for each of `lists`, each opening its page of the
 * same panel. The investments' values, prices and dividends (#1279), the
 * envelopes' « Ajouter », « Retirer », « Déplacer » (#1632). `children` are
 * the few fields only one of them has, under them.
 */
export function MoneySheet({
  badge,
  walk,
  name,
  gesture,
  facts = [],
  amount,
  day,
  lists = [],
  disabled = false,
  children,
  ...sheet
}: Omit<
  ComponentProps<typeof HalfFormSheet>,
  'children' | 'page' | 'card' | 'about'
> & {
  badge: MoneyBadge
  /** Several amounts, one after the other in the same panel (#1635). */
  walk?: MoneyWalk
  /** What the amount is about: the account, the security, the envelope. */
  name: string
  /** « Nouvelle valeur », when the key does not say it. */
  gesture?: string
  facts?: readonly PanelFact[]
  amount: AmountEntry
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  lists?: readonly ListEntry[]
  children?: ReactNode
}) {
  const id = useId()
  /** The page open: the day's, or a list's by its place. */
  const [choosing, setChoosing] = useState<'day' | number | null>(null)
  // Each opening starts on the form.
  useEffect(() => {
    if (!sheet.open) setChoosing(null)
  }, [sheet.open])
  useFocusOnTurn(`${id}-amount`, sheet.open, walk?.current)
  const wrongDay = dayError(day)
  const { most, ...figure } = amount
  const cents = most ? parseEurosToCents(amount.value) : null
  const over = overLimit(cents, most)
  return (
    <HalfFormSheet
      {...sheet}
      card
      disabled={
        disabled || over || amount.error !== undefined || wrongDay !== undefined
      }
      page={choicePage({ choosing, day, lists }, () => setChoosing(null))}
    >
      <MoneyCard
        badge={badge}
        walk={walk}
        name={name}
        gesture={gesture}
        overdrawn={
          amount.kind === 'signed' && signOf(amount.value).sign === 'out'
        }
        facts={factsWithin(facts, cents, most)}
        id={`${id}-amount`}
        error={amount.error}
      >
        <WithShortcut
          shortcut={most ? takeMost(most, cents) : null}
          onPress={(all) => amount.onChange(centsToInput(all))}
        >
          {/* A field of its own for each amount of a walk. */}
          <AmountInput
            key={walk?.current}
            {...figure}
            id={`${id}-amount`}
            error={amount.error ?? over}
          />
        </WithShortcut>
      </MoneyCard>
      {day && (
        <ChoiceField
          label={day.label ?? 'Jour'}
          icon={
            <IconDisc size="lg" tone="tint" color="var(--primary)">
              <CalendarIcon />
            </IconDisc>
          }
          value={chosenDay(day.value, day.today)}
          error={wrongDay}
          onOpen={() => setChoosing('day')}
        />
      )}
      {lists.map((list, index) => (
        <ListField
          key={list.label}
          list={list}
          onOpen={() => setChoosing(index)}
        />
      ))}
      {children}
    </HalfFormSheet>
  )
}

function ListField({ list, onOpen }: { list: ListEntry; onOpen: () => void }) {
  const chosen = list.choices.find(({ id }) => id === list.value)
  const none = list.none?.id === list.value ? list.none : undefined
  return (
    <ChoiceField
      label={list.label}
      icon={chosen?.icon ?? none?.icon}
      value={none?.hint ?? chosen?.label ?? 'Choisir'}
      note={none ? undefined : chosen?.note}
      hint={none !== undefined}
      onOpen={onOpen}
    />
  )
}

/** The calendar or the list that takes the form's place; a choice goes back. */
function choicePage(
  {
    choosing,
    day,
    lists,
  }: {
    choosing: 'day' | number | null
    day?: DayEntry
    lists: readonly ListEntry[]
  },
  onBack: () => void,
): HalfSheetPage | undefined {
  if (choosing === 'day' && day)
    return {
      title: day.label ?? 'Jour',
      onBack,
      content: (
        <DayCalendar
          value={day.value}
          today={day.today}
          max={day.max}
          onChange={(value) => {
            day.onChange(value)
            onBack()
          }}
        />
      ),
    }
  const list = typeof choosing === 'number' ? lists[choosing] : undefined
  if (list)
    return {
      title: list.label,
      onBack,
      content: (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <ChoiceList
            label={list.label}
            choices={list.choices}
            value={list.value}
            onChange={(value) => {
              list.onChange(value)
              onBack()
            }}
          />
        </div>
      ),
    }
  return undefined
}
