import { useIsMobile } from '@capi/ui'
import { useEffect, useRef } from 'react'
import { amountKeyOf, pressAmountKey } from '@capi/shared/amounts'
import { isTextEntry } from '#/lib/text-entry'
import { TAP_BLUR_MS } from './manual-steps'
import type { Step } from './manual-steps'

/** Was the last tap on another control, just before `target` lost focus? */
function tappedAnotherControl(
  tap: { target: Element; at: number } | null,
  target: Element,
): boolean {
  return (
    tap !== null &&
    tap.target !== target &&
    performance.now() - tap.at < TAP_BLUR_MS &&
    tap.target.closest(
      'button, a, input, textarea, select, [role="button"]',
    ) !== null
  )
}

/**
 * The focus and keys of `ManualTransactionSheet`: each step starts on its
 * heading (read out by screen readers), the amount step on its field, so
 * typing goes straight to it; digits typed anywhere on the amount step go
 * to the amount, Enter moves on (or saves), never while typing in a field.
 */
export function useManualKeys({
  open,
  at,
  amount,
  moveOn,
}: {
  open: boolean
  /** The step and screen shown; `split`: the amount is the split's. */
  at: { step: Step; detour: string | null; split: boolean }
  amount: {
    set: (update: (current: string) => string) => void
    error: string | null
  }
  /** After the amount, adding (none: an edit). */
  moveOn: (() => void) | null
}) {
  const isMobile = useIsMobile()
  const amountRef = useRef<HTMLInputElement>(null)
  const stepRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  /** The last tap in the sheet: a blur it caused is not a keyboard's ✓. */
  const lastTap = useRef<{ target: Element; at: number } | null>(null)
  const onAmount = at.step === 'amount' && !at.split && at.detour === null

  function focusStep() {
    if (onAmount) amountRef.current?.focus({ preventScroll: true })
    else stepRef.current?.focus({ preventScroll: true })
  }
  // On a step change, right in the commit that shows it: a later frame
  // could take the focus from a field the user already taps or types in.
  // The opening is focused by the sheet or dialog (its content mounts a
  // render later).
  useEffect(() => {
    if (!open) return
    focusStep()
  }, [open, at.step, at.detour])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as Element
    if (isTextEntry(target) || target instanceof HTMLSelectElement) return
    const key = onAmount ? amountKeyOf(event.key) : null
    if (key) {
      event.preventDefault()
      amount.set((current) => pressAmountKey(current, key))
    } else if (
      event.key === 'Enter' &&
      !(target instanceof HTMLButtonElement)
    ) {
      event.preventDefault()
      formRef.current?.requestSubmit()
    }
  }

  // A phone's decimal keyboard has no Enter: closing it (its ✓) with a
  // valid amount moves on to the details, as Enter does on a computer. Not
  // when the keyboard closes for a tap on a button (‹, ›, a step, ✕), nor
  // in an edit.
  function onAmountBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (!isMobile || !moveOn) return
    if (tappedAnotherControl(lastTap.current, event.currentTarget)) return
    if (amount.error) return
    moveOn()
  }

  return {
    refs: { amountRef, stepRef, formRef, lastTap },
    focusStep,
    onKeyDown,
    onAmountBlur,
  }
}
