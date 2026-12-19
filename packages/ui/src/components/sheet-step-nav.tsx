import { ChevronLeftIcon } from 'lucide-react'
import { Portal } from 'radix-ui'
import * as React from 'react'

import { Button } from './button'
import { cn } from '../lib/utils'
import { PANEL_CLOSE } from './panel-close'

/** Room the pill takes above the keyboard while typing: 44px keys + frame. */
const PILL_ROOM_TYPING = '76px'

/**
 * Where a stepped editor's ‹ and main action go (#891, #1041): a full-screen
 * panel (phones) keeps them in a pill at its bottom (`SheetStepNav`), a modal
 * puts them around the steps (`SheetStepRail`).
 */
export function isFullScreenPanel(bar: HTMLElement | null): boolean {
  return (
    bar?.closest<HTMLElement>('[data-slot=sheet-content]')?.dataset['side'] ===
    'screen'
  )
}

/**
 * Sheet Step Rail
 * A modal's steps (#1041, the owner's « B · Autour des étapes »): ‹ and the
 * main action frame them, under the title, so nothing floats over the end
 * of the panel (« Supprimer l'opération » was hidden under the pill).
 */
export function SheetStepRail({
  steps,
  onBack,
  backLabel,
  action,
}: {
  steps: React.ReactNode
  onBack?: () => void
  backLabel: string
  action?: React.ReactNode
}) {
  // Not a stepped editor: nothing to frame.
  if (steps === undefined) return null
  return (
    <div className="flex items-start gap-1 px-3 [&>[data-slot=sheet-step-rail]>[data-slot=sheet-steps]]:px-1">
      <Button
        type="button"
        variant="secondary"
        iconOnly
        aria-label={backLabel}
        disabled={!onBack}
        onClick={onBack}
        // Level with the steps' 36px rounds.
        className={cn(PANEL_CLOSE, '-mt-[2px]', 'disabled:opacity-40')}
      >
        <ChevronLeftIcon aria-hidden />
      </Button>
      <div data-slot="sheet-step-rail" className="min-w-0 flex-1">
        {steps}
      </div>
      <span className="-mt-[2px] shrink-0">
        {action ?? <span aria-hidden className="block size-[40px]" />}
      </span>
    </div>
  )
}

type StepsProps = {
  steps?: readonly { key: string; label: string }[]
  current?: string
}

/** The `steps` and `current` of a `SheetSteps` element, when it is one. */
function stepsOf(steps: React.ReactNode) {
  if (!React.isValidElement(steps)) return null
  const props = steps.props as StepsProps
  if (!props.steps || props.current === undefined) return null
  const index = props.steps.findIndex((step) => step.key === props.current)
  return index < 0 ? null : { list: props.steps, index }
}

/**
 * What the earlier steps chose (« − 12,50 € · Restaurants »), from their
 * names: under the title once the steps sit in the bottom dock (#1212).
 */
export function stepSummary(steps: React.ReactNode): string {
  const found = stepsOf(steps)
  if (!found) return ''
  return found.list
    .slice(0, found.index)
    .map((step) => step.label)
    .join(' · ')
}

/**
 * Sheet Step Nav
 * The bottom dock of a stepped editor (#891 « 1 · Barre givrée », #1212
 * « A · Dock en bas » + « 2 · Étape en capsule »): one floating frosted
 * pill holding ‹ (greyed out on the first step), the steps (the one shown
 * as a capsule with its name) and the main action, under the thumb; above
 * it, the step's own tools (`SheetDock`: a search). It sits at the bottom
 * of the panel, which fits the part of the screen the keyboard leaves
 * free, so it stays above the keyboard.
 */
export function SheetStepNav({
  anchor,
  onBack,
  backLabel,
  action,
  steps,
}: {
  anchor: HTMLElement | null
  onBack?: () => void
  backLabel: string
  action?: React.ReactNode
  steps: React.ReactNode
}) {
  const inDock = stepsOf(steps)
    ? React.cloneElement(steps as React.ReactElement<{ dock?: boolean }>, {
        dock: true,
      })
    : null
  const panel = anchor?.closest<HTMLElement>(
    '[data-slot=sheet-content], [data-slot=dialog-content]',
  )
  // The pill is moved out of the editor's form: a submitting action stays
  // tied to it through its `form` attribute (the form gets an id if none).
  const form = anchor?.closest('form') ?? null
  const fallbackId = React.useId()
  const formId = form ? form.id || fallbackId : undefined
  React.useLayoutEffect(() => {
    if (form && !form.id) form.id = fallbackId
  }, [form, fallbackId])
  const tied =
    formId && React.isValidElement<{ form?: string }>(action)
      ? React.cloneElement(action, { form: formId })
      : action
  // What scrolls ends clear of the pill while typing too (sheet.tsx).
  React.useLayoutEffect(() => {
    if (!panel) return
    panel.style.setProperty('--pill-room-typing', PILL_ROOM_TYPING)
    return () => {
      panel.style.removeProperty('--pill-room-typing')
    }
  }, [panel])
  if (!panel) return null
  return (
    <Portal.Root container={panel} asChild>
      <div
        data-slot="sheet-step-nav"
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2',
          'px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]',
          // On the narrowest phones, room for each step's 44px target.
          'max-[359px]:px-2',
          // While typing, right above the keyboard, like Safari's address
          // bar (the owner, 2026-12-19, #1228). In the installed app the
          // visible area already ends above iOS's ⌃ ⌄ ✓ bar (seen on his
          // iPhone): 8px of air; in a Safari tab, also clear of the address
          // pill (the allowance minus that bar).
          'group-data-keyboard-open/sheet:pb-[calc(var(--keyboard-accessory,50px)-42px)]',
        )}
      >
        {/* A step's own tools (`SheetDock`), above the pill: both stay
            above the keyboard while one types. */}
        <div
          data-slot="sheet-dock"
          className="pointer-events-auto w-full max-w-md empty:hidden"
        />
        <div
          className={cn(
            'glass-panel pointer-events-auto flex w-full max-w-md items-center justify-between gap-0.5 rounded-full p-1.5',
            'max-[359px]:gap-0 max-[359px]:p-1',
          )}
        >
          <Button
            type="button"
            variant="secondary"
            iconOnly
            aria-label={backLabel}
            disabled={!onBack}
            onClick={onBack}
            className={cn(
              PANEL_CLOSE,
              // 44px (#1212): the steps' capsule needs the room.
              'size-[44px] [&_svg]:size-[22px]',
              'disabled:opacity-40',
            )}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          {inDock && <div className="min-w-0 flex-1">{inDock}</div>}
          <span className="shrink-0 [&_[data-slot=button]]:size-[44px] [&_svg]:size-[22px]">
            {tied ?? <span aria-hidden className="block size-[44px]" />}
          </span>
        </div>
      </div>
    </Portal.Root>
  )
}
