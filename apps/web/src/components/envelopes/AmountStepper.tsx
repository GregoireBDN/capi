import { cn } from '@capi/ui'
import { MinusIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  centsToInput,
  LARGE_AMOUNT_CENTS,
  parseEurosToCents,
} from '@capi/shared/amounts'
import { AmountField, BigAmountField } from '#/components/amount'
import { formatWholeEuros } from '@capi/shared/money'
import { RoundKey } from './RoundKey'

interface AmountStepperProps {
  id: string
  /** What is typed, as in `AmountField`. */
  value: string
  onChange: (value: string) => void
  stepCents: number
  /** Where − stops. */
  minCents?: number
  color: string
  /**
   * The amount is what the panel is for (#1265, « A · Grand chiffre »): in
   * the figures' font on the caller's white card, no field around it.
   */
  big?: boolean
  /** With `big`, the amount's name for readers. */
  label?: string
  /** With `big`, a message under the amount: it is refused as it is. */
  error?: string | null
}

/** An amount to type, between − and + keys that move it by one step. */
export function AmountStepper({
  id,
  value,
  onChange,
  stepCents,
  minCents = 0,
  color,
  big = false,
  label = 'Montant',
  error = null,
}: AmountStepperProps) {
  const cents = parseEurosToCents(value) ?? 0
  const step = formatWholeEuros(stepCents)
  const field: ReactNode = big ? (
    <BigAmountField
      id={id}
      label={label}
      value={value}
      onValueChange={(typed) => onChange(typed)}
      maxCents={LARGE_AMOUNT_CENTS}
      error={error}
    />
  ) : (
    <AmountField
      id={id}
      groupClassName="flex-1"
      maxCents={LARGE_AMOUNT_CENTS}
      placeholder="0"
      value={value}
      onValueChange={(typed) => onChange(typed)}
    />
  )
  return (
    <div className={cn('flex items-center gap-2', big && 'justify-between')}>
      <RoundKey
        label={`− ${step}`}
        tone="light"
        color={color}
        disabled={cents <= minCents}
        onClick={() =>
          onChange(centsToInput(Math.max(minCents, cents - stepCents)))
        }
      >
        <MinusIcon />
      </RoundKey>
      {field}
      <RoundKey
        label={`+ ${step}`}
        // Both pale beside a big figure: « Enregistrer » is the one full key.
        tone={big ? 'light' : 'filled'}
        color={color}
        onClick={() => onChange(centsToInput(cents + stepCents))}
      >
        <PlusIcon />
      </RoundKey>
    </div>
  )
}
