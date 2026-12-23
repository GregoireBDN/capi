import { MinusIcon, PlusIcon } from 'lucide-react'
import {
  AmountField,
  LARGE_AMOUNT_CENTS,
  centsToInput,
  parseEurosToCents,
} from '#/components/amount'
import { formatWholeEuros } from '#/lib/money'
import { RoundKey } from './EstimateCard'

/** An amount to type, between − and + keys that move it by one step. */
export function AmountStepper({
  id,
  value,
  onChange,
  stepCents,
  minCents = 0,
  color,
}: {
  id: string
  /** What is typed, as in `AmountField`. */
  value: string
  onChange: (value: string) => void
  stepCents: number
  /** Where − stops. */
  minCents?: number
  color: string
}) {
  const cents = parseEurosToCents(value) ?? 0
  const step = formatWholeEuros(stepCents)
  return (
    <div className="flex items-center gap-2">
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
      <AmountField
        id={id}
        groupClassName="flex-1"
        maxCents={LARGE_AMOUNT_CENTS}
        placeholder="0"
        value={value}
        onValueChange={(typed) => onChange(typed)}
      />
      <RoundKey
        label={`+ ${step}`}
        tone="filled"
        color={color}
        onClick={() => onChange(centsToInput(cents + stepCents))}
      >
        <PlusIcon />
      </RoundKey>
    </div>
  )
}
