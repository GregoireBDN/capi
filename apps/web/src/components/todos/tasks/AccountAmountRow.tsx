import { formatWholeEuros } from '@capi/shared/money'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { cn } from '@capi/ui'
import { useId } from 'react'
import type { DashboardAccountDto } from '#/api/types.gen'
import { AmountField, useSignedText } from '#/components/amount'

/**
 * An account and today's amount beside it, on a computer: its last one shown
 * pale until something is typed.
 */
export function AccountAmountRow({
  account,
  signed,
  text,
  wrong,
  onChange,
}: {
  account: DashboardAccountDto
  /** It may be below zero: a − in front turns it. */
  signed: boolean
  text: string
  wrong: boolean
  onChange: (text: string) => void
}) {
  const id = useId()
  const { sign, onSignChange, ...field } = useSignedText(text, onChange)
  return (
    <div className="bg-primary/6 focus-within:ring-ring/50 flex min-h-[58px] items-center gap-3 rounded-[17px] pr-2 pl-4 focus-within:ring-[3px]">
      <label
        htmlFor={id}
        className="min-w-0 flex-1 py-2 text-[17px] leading-tight font-semibold break-words"
      >
        {account.name}
      </label>
      <AmountField
        {...field}
        {...(signed ? { sign, onSignChange } : {})}
        id={id}
        maxCents={LARGE_AMOUNT_CENTS}
        aria-invalid={wrong || undefined}
        placeholder={
          account.balanceCents === null
            ? '0'
            : formatWholeEuros(Math.abs(account.balanceCents)).replace(
                /\s€$/,
                '',
              )
        }
        // « + » says nothing: only the « − » of an overdraft, typed, is shown.
        groupClassName="[&_[data-slot=input-group-addon]:has([aria-pressed=false])]:hidden h-[48px] w-[55%] shrink-0 border-0 bg-transparent! bg-none! shadow-none!"
        className={cn(
          'font-figure h-full px-1 text-right text-[28px]! leading-none placeholder:opacity-55',
          wrong && 'text-destructive',
        )}
      />
    </div>
  )
}
