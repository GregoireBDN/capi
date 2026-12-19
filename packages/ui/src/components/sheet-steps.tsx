import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

interface SheetStep {
  /** Identifies the step (given back to `onSelect`). */
  key: string
  /** Its short name, under its icon (« Montant »). */
  label: string
  icon: React.ReactNode
  /**
   * What the step chose, as a colour (a category's): its icon then takes
   * it, on a round tinted like `CategoryIcon`'s tile.
   */
  color?: string | null
  /** Not reachable yet: an earlier step is not filled in. */
  disabled?: boolean
}

type SheetStepsProps = Omit<React.ComponentProps<'nav'>, 'onSelect'> & {
  steps: readonly SheetStep[]
  /** The step shown. */
  current: string
  /** Goes to a step; without it the steps only show where one is. */
  onSelect?: (key: string) => void
  /**
   * In the bottom dock of a phone (#1212): the same rounds on their line,
   * smaller and without names (each round still says its own), the line a
   * soft rounded thread.
   */
  dock?: boolean
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Sheet Steps
 * Where a stepped editor is (#385, under its `SheetBar`): one round icon
 * per step with its name, linked by a line that fills up to the step shown,
 * like a progress bar. The steps before it and those already reachable
 * open with a tap; a step that needs an earlier one filled in is greyed out.
 */
function SheetSteps({
  steps,
  current,
  onSelect,
  dock = false,
  className,
  ...props
}: SheetStepsProps) {
  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.key === current),
  )
  return (
    <nav
      data-slot="sheet-steps"
      aria-label="Étapes"
      data-dock={dock || undefined}
      className={cn(dock ? 'min-w-0' : 'px-3 pb-3', className)}
      {...props}
    >
      <ol className="flex items-start">
        {steps.map((step, index) => (
          <StepItem
            key={step.key}
            step={step}
            index={index}
            currentIndex={currentIndex}
            onSelect={onSelect}
            dock={dock}
          />
        ))}
      </ol>
    </nav>
  )
}

type StepState = { isCurrent: boolean; done: boolean; reachable: boolean }

/**
 * A step in the dock (#1212, the owner's « 1 · Perles »): its icon alone,
 * one colour, nothing like a key. Done and current in blue (done softer),
 * the current one underlined; to come in ink grey; not yet reachable faint.
 */
function dockStepClass(step: SheetStep, { isCurrent, done }: StepState) {
  return cn(
    'relative z-10 flex h-[36px] w-[30px] items-center justify-center outline-none [&_svg]:size-[20px]',
    'pointer-coarse:touch-hitbox focus-visible:rounded-md focus-visible:ring-3 focus-visible:ring-ring/50',
    done && 'text-primary [&_svg]:opacity-55',
    isCurrent && 'text-primary cursor-default',
    !isCurrent &&
      !done &&
      (step.disabled ? 'text-muted-foreground/35' : 'text-muted-foreground'),
  )
}

/** The line from the previous step, filled once reached. */
function threadClass(step: SheetStep, reached: boolean, dock: boolean) {
  if (!dock)
    return cn(
      'absolute top-[17px] right-1/2 h-[2px] w-full',
      reached ? 'bg-primary' : 'bg-border',
    )
  // The dock's thread: fine, clear of the icons, dotted before a step
  // that can't be reached yet.
  return cn(
    'absolute top-[17px] right-[calc(50%+21px)] w-[calc(100%-42px)] rounded-full',
    reached ? 'h-[2px] bg-primary' : 'h-[2px] bg-border',
    step.disabled &&
      'h-0 border-t-2 border-dotted border-border bg-transparent',
  )
}

/** A step's round: its colour by state. */
function stepButtonClass(
  step: SheetStep,
  { isCurrent, done, reachable }: StepState,
) {
  return cn(
    'relative z-10 flex size-[36px] items-center justify-center rounded-full border-2 transition-colors outline-none',
    'pointer-coarse:touch-hitbox [&_svg]:size-[18px]',
    'focus-visible:ring-3 focus-visible:ring-ring/50',
    isCurrent &&
      'border-primary bg-primary text-primary-foreground ring-4 ring-primary/20',
    // Done: a light blue round (opaque, the line stays behind it).
    done &&
      'border-primary bg-[color-mix(in_srgb,var(--primary)_14%,var(--popover))] text-primary',
    !isCurrent &&
      !done &&
      (step.disabled
        ? 'border-border bg-muted text-muted-foreground/60'
        : 'border-border bg-popover text-foreground'),
    isCurrent || !reachable ? 'cursor-default' : 'cursor-pointer',
  )
}

/** A step chosen as a colour (a category's): its round takes it. */
function tintStyle(step: SheetStep): React.CSSProperties | undefined {
  const tinted = step.color && !step.disabled ? step.color : null
  if (!tinted) return undefined
  const ink = `color-mix(in oklab, ${tinted} 82%, var(--foreground))`
  return {
    color: ink,
    borderColor: ink,
    backgroundColor: `color-mix(in srgb, ${tinted} 14%, var(--popover))`,
    '--tw-ring-color': `color-mix(in srgb, ${tinted} 30%, transparent)`,
  } as React.CSSProperties
}

function StepItem({
  step,
  index,
  currentIndex,
  onSelect,
  dock,
}: {
  step: SheetStep
  index: number
  currentIndex: number
  onSelect?: (key: string) => void
  dock: boolean
}) {
  const state: StepState = {
    isCurrent: index === currentIndex,
    done: index < currentIndex,
    reachable: !step.disabled && onSelect !== undefined,
  }
  const { isCurrent, done } = state
  return (
    <li className="relative flex min-w-0 flex-1 flex-col items-center">
      {index > 0 && (
        <span
          aria-hidden
          className={threadClass(step, index <= currentIndex, dock)}
        />
      )}
      <button
        type="button"
        disabled={!isCurrent && !state.reachable}
        aria-current={isCurrent ? 'step' : undefined}
        aria-label={`${index + 1}. ${step.label}${done ? ', fait' : ''}`}
        onClick={() => {
          if (!isCurrent) onSelect?.(step.key)
        }}
        // One colour in the dock: no category tint (the owner, #1212).
        style={dock ? undefined : tintStyle(step)}
        className={
          dock ? dockStepClass(step, state) : stepButtonClass(step, state)
        }
      >
        {step.icon}
        {dock && state.isCurrent && (
          // The current step's mark (not ::after, the touch area's).
          <span
            aria-hidden
            className="bg-primary absolute inset-x-[7px] bottom-0 h-[3px] rounded-full"
          />
        )}
      </button>
      <span
        aria-hidden
        hidden={dock}
        className={cn(
          'mt-1 max-w-full truncate px-1 text-[12px] leading-tight',
          isCurrent
            ? 'font-semibold text-foreground'
            : step.disabled
              ? 'text-muted-foreground/60'
              : 'text-muted-foreground',
        )}
      >
        {step.label}
      </span>
    </li>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { SheetSteps, type SheetStep, type SheetStepsProps }
