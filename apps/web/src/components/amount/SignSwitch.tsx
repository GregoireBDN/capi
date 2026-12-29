import { cn } from '@capi/ui/lib/utils'
import { MinusIcon, PlusIcon } from 'lucide-react'
import type { AmountSign } from '@capi/shared/amounts'

/**
 * One key beside a balance, which may be below zero (#1635): « + » over « − »,
 * a blue disc on the one in effect. A click slides it to the other, a second
 * one back. A phone's decimal pad has no minus. The app's `SignSwitch`.
 */
export function SignSwitch({
  sign,
  onTurn,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
}) {
  const out = sign === 'out'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={out}
      aria-label="À découvert"
      onClick={() => onTurn(out ? 'in' : 'out')}
      className="focus-visible:ring-ring/50 relative flex h-[90px] w-[48px] shrink-0 cursor-pointer flex-col items-center justify-between rounded-full bg-[color-mix(in_srgb,var(--primary)_12%,var(--card))] p-[4px] outline-none transition-transform focus-visible:ring-[3px] active:scale-95"
    >
      <span
        aria-hidden
        className={cn(
          'bg-primary absolute top-[4px] left-[4px] size-[40px] rounded-full shadow-sm transition-transform duration-250 ease-out motion-reduce:transition-none',
          out && 'translate-y-[42px]',
        )}
      />
      {[PlusIcon, MinusIcon].map((Icon, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            'relative grid size-[40px] place-items-center transition-colors [&>svg]:size-[21px] [&>svg]:stroke-[2.8]',
            out === (index === 1) ? 'text-primary-foreground' : 'text-primary',
          )}
        >
          <Icon />
        </span>
      ))}
    </button>
  )
}
