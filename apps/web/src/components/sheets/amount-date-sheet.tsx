import {
  DateField,
  Field,
  FieldError,
  FieldLabel,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@capi/ui'
import { useId } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  useSignedText,
} from '#/components/amount'
import { HalfFormSheet } from './half-form-sheet'

interface AmountEntry {
  /**
   * `euros` (never below zero), `signed` (− / + before it: an overdraft) or
   * `price` (more than two decimals, kept as exact text). `euros` by default.
   */
  kind?: 'euros' | 'signed' | 'price'
  label: string
  /** The text as typed: the caller reads it into cents or a decimal. */
  value: string
  onChange: (value: string) => void
  error?: string
}

interface DayEntry {
  label?: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (value: string) => void
}

/** The figure is what the panel is for: larger than the other fields. */
const AMOUNT_GROUP = 'h-[56px]'
const AMOUNT_INPUT =
  'h-full text-[24px] font-semibold tabular-nums md:text-[24px]'

type AmountInputProps = Omit<AmountEntry, 'kind' | 'label' | 'error'> & {
  id: string
  placeholder: string
  'aria-invalid': boolean
}

function EurosInput({ onChange, ...props }: AmountInputProps) {
  return (
    <AmountField
      {...props}
      maxCents={LARGE_AMOUNT_CENTS}
      groupClassName={AMOUNT_GROUP}
      className={AMOUNT_INPUT}
      onValueChange={(typed) => onChange(typed)}
    />
  )
}

function SignedInput({ value, onChange, ...props }: AmountInputProps) {
  const signed = useSignedText(value, onChange)
  return (
    <AmountField
      {...props}
      {...signed}
      maxCents={LARGE_AMOUNT_CENTS}
      groupClassName={AMOUNT_GROUP}
      className={AMOUNT_INPUT}
    />
  )
}

/** A price is not an amount (#326): its decimals are kept as typed. */
function PriceInput({ onChange, ...props }: AmountInputProps) {
  return (
    <InputGroup className={AMOUNT_GROUP}>
      <InputGroupInput
        {...props}
        inputMode="decimal"
        autoComplete="off"
        className={AMOUNT_INPUT}
        onChange={(event) => onChange(event.target.value)}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupText>€</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}

const AMOUNT_INPUTS = {
  euros: EurosInput,
  signed: SignedInput,
  price: PriceInput,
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
 * amount first, in large, then the day it was right (never in the future);
 * `children` are the few fields only one of them has, under both.
 */
export function AmountDateSheet({
  amount,
  day,
  today,
  note,
  disabled = false,
  children,
  ...sheet
}: Omit<ComponentProps<typeof HalfFormSheet>, 'children'> & {
  amount: AmountEntry
  /** Absent when the day isn't a choice. */
  day?: DayEntry
  /** Today in Europe/Paris: the latest day offered. */
  today: string
  /** One line above the fields, only when it changes what is typed. */
  note?: ReactNode
  children?: ReactNode
}) {
  const id = useId()
  const { kind = 'euros', label, error, ...entry } = amount
  const AmountInput = AMOUNT_INPUTS[kind]
  const wrongDay = dayError(day, today)
  return (
    <HalfFormSheet
      {...sheet}
      disabled={disabled || error !== undefined || wrongDay !== undefined}
    >
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
      <Field data-invalid={error !== undefined}>
        <FieldLabel htmlFor={`${id}-amount`}>{label}</FieldLabel>
        <AmountInput
          {...entry}
          placeholder="0,00"
          id={`${id}-amount`}
          aria-invalid={error !== undefined}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      {day && (
        <Field data-invalid={wrongDay !== undefined}>
          <FieldLabel htmlFor={`${id}-day`}>{day.label ?? 'Date'}</FieldLabel>
          <DateField
            id={`${id}-day`}
            title={day.label ?? 'Date'}
            max={today}
            value={day.value}
            aria-invalid={wrongDay !== undefined}
            onChange={day.onChange}
          />
          {wrongDay && <FieldError>{wrongDay}</FieldError>}
        </Field>
      )}
      {children}
    </HalfFormSheet>
  )
}
