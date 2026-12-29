import { cn, FieldError } from '@capi/ui'
import { useId, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { BigAmountField, useSignedText } from '#/components/amount'
import { DayStrip } from '#/components/dates'
import { HalfFormSheet } from './half-form-sheet'
import { useHeldHeight } from './held-height'

interface AmountEntry {
  /**
   * `euros` (never below zero), `signed` (− / + before it: an overdraft) or
   * `price` (more than two decimals, kept as exact text). `euros` by default.
   */
  kind?: 'euros' | 'signed' | 'price'
  /** What the figure is, for screen readers: the title says it. */
  label: string
  /** The text as typed: the caller reads it into cents or a decimal. */
  value: string
  onChange: (value: string) => void
  error?: string
}

interface DayEntry {
  /** Over the days, when the title does not say it (« Investi au »). */
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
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
 * for a value, a price, the cash, the invested amount and a dividend. The
 * amount first, as the big figure, then the week the day is chosen in (never
 * in the future), as in the app (#1556); its calendar takes the panel's
 * place. `children` are the few fields only one of them has, under both.
 */
export function AmountDateSheet({
  amount,
  day,
  today,
  disabled = false,
  children,
  ...sheet
}: Omit<ComponentProps<typeof HalfFormSheet>, 'children'> & {
  amount: AmountEntry
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  /** Today in Europe/Paris: the latest day offered. */
  today: string
  children?: ReactNode
}) {
  const wrongDay = dayError(day, today)
  return (
    <HalfFormSheet
      {...sheet}
      disabled={
        disabled || amount.error !== undefined || wrongDay !== undefined
      }
    >
      <AmountAndDay amount={amount} day={day} wrongDay={wrongDay} today={today}>
        {children}
      </AmountAndDay>
    </HalfFormSheet>
  )
}

/** Inside the panel: each opening starts with the calendar closed. */
function AmountAndDay({
  amount,
  day,
  wrongDay,
  today,
  children,
}: {
  amount: AmountEntry
  day?: DayEntry
  wrongDay?: string
  today: string
  children?: ReactNode
}) {
  const id = useId()
  const frame = useRef<HTMLDivElement>(null)
  const [picking, setPicking] = useState(false)
  useHeldHeight(frame, picking ? 'page' : 'form')
  return (
    <div ref={frame} className="space-y-4">
      <div className={cn(picking && 'hidden')}>
        <AmountInput {...amount} id={`${id}-amount`} />
        {amount.error && (
          <FieldError id={`${id}-amount-error`} className="justify-center">
            {amount.error}
          </FieldError>
        )}
      </div>
      {day && (
        <div role="group" aria-label={day.label ?? 'Date'}>
          {day.label && !picking && (
            <p
              aria-hidden
              className="text-muted-foreground px-1.5 pb-1.5 text-[16px]"
            >
              {day.label}
            </p>
          )}
          <DayStrip
            distant
            value={day.value}
            onChange={day.onChange}
            today={today}
            invalid={wrongDay !== undefined}
            onPickingChange={setPicking}
          />
          {wrongDay && <FieldError>{wrongDay}</FieldError>}
        </div>
      )}
      {children && (
        <div className={cn('space-y-4', picking && 'hidden')}>{children}</div>
      )}
    </div>
  )
}
