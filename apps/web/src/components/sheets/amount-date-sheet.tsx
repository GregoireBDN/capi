import { CalendarIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { IconDisc } from '@capi/ui'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { chosenDay } from '@capi/shared/panel-facts'
import type { PanelFact } from '@capi/shared/panel-facts'
import { BigAmountField, useSignedText } from '#/components/amount'
import { DayCalendar } from '#/components/dates'
import { ChoiceList } from '#/components/shared'
import type { Choice } from '#/components/shared'
import { ChoiceField } from './choice-field'
import { HalfFormSheet } from './half-form-sheet'
import type { HalfSheetPage } from './half-form-sheet'
import { MoneyCard } from './money-card'
import type { MoneyBadge } from './money-card'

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
}

interface DayEntry {
  /** What the day is: « Versé jusqu’au », « Reçu le ». « Jour » by default. */
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (value: string) => void
}

/** One among a list: the line that paid a dividend. */
interface ListEntry {
  label: string
  choices: readonly Choice[]
  value: string
  /** The choice that names none, and what the field asks for then. */
  none?: { id: string; hint: string }
  onChange: (value: string) => void
}

function AmountInput({
  id,
  kind = 'euros',
  label,
  value,
  onChange,
  error,
}: AmountEntry & { id: string }) {
  const signed = useSignedText(value, onChange)
  const shared = { id, label, error, maxCents: LARGE_AMOUNT_CENTS }
  if (kind === 'signed') return <BigAmountField {...shared} {...signed} />
  return (
    <BigAmountField
      {...shared}
      // A price is not an amount (#326): its decimals are kept as typed.
      exact={kind === 'price'}
      value={value}
      onValueChange={(typed) => onChange(typed)}
    />
  )
}

function dayError(day: DayEntry | undefined, today: string) {
  if (!day) return undefined
  if (day.value === '') return 'Indiquez une date'
  if (day.value > today) return 'La date ne peut pas être dans le futur'
  return undefined
}

/**
 * « Un montant, une date » (#1279): the one half panel of the investments,
 * for a value, a balance, a price, the cash, the invested amount and a
 * dividend, on the model of every money panel (#1631): the `MoneyCard` with
 * the amount, then a field for the day (never in the future) and one for a
 * `list`, each opening its page of the same panel. `children` are the few
 * fields only one of them has, under them.
 */
export function AmountDateSheet({
  badge,
  name,
  gesture,
  facts,
  amount,
  day,
  list,
  today,
  disabled = false,
  children,
  ...sheet
}: Omit<
  ComponentProps<typeof HalfFormSheet>,
  'children' | 'page' | 'card' | 'about'
> & {
  badge: MoneyBadge
  /** What the amount is about: the account, the security. */
  name: string
  /** « Nouvelle valeur », « Prix d’une part ». */
  gesture: string
  facts?: readonly PanelFact[]
  amount: AmountEntry
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  list?: ListEntry
  /** Today in Europe/Paris: the latest day offered. */
  today: string
  children?: ReactNode
}) {
  const id = useId()
  const [choosing, setChoosing] = useState<'day' | 'list' | null>(null)
  // Each opening starts on the form.
  useEffect(() => {
    if (!sheet.open) setChoosing(null)
  }, [sheet.open])
  const wrongDay = dayError(day, today)
  return (
    <HalfFormSheet
      {...sheet}
      card
      disabled={
        disabled || amount.error !== undefined || wrongDay !== undefined
      }
      page={choicePage({ choosing, day, list, today }, () => setChoosing(null))}
    >
      <MoneyCard
        badge={badge}
        name={name}
        gesture={gesture}
        facts={facts}
        id={`${id}-amount`}
        error={amount.error}
      >
        <AmountInput {...amount} id={`${id}-amount`} />
      </MoneyCard>
      {day && (
        <ChoiceField
          label={day.label ?? 'Jour'}
          icon={
            <IconDisc size="lg" tone="tint" color="var(--primary)">
              <CalendarIcon />
            </IconDisc>
          }
          value={chosenDay(day.value, today)}
          error={wrongDay}
          onOpen={() => setChoosing('day')}
        />
      )}
      {list && <ListField list={list} onOpen={() => setChoosing('list')} />}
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
      icon={chosen?.icon}
      value={none?.hint ?? chosen?.label ?? 'Choisir'}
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
    list,
    today,
  }: {
    choosing: 'day' | 'list' | null
    day?: DayEntry
    list?: ListEntry
    today: string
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
          today={today}
          onChange={(value) => {
            day.onChange(value)
            onBack()
          }}
        />
      ),
    }
  if (choosing === 'list' && list)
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
