import { useIsMobile } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  AssistantId,
  AssistantState,
  SkillState,
} from '@capi/shared/assistants'
import { AssistantCards } from './AssistantCards'
import { AssistantLogo } from '#/components/brand'
import { isMac } from './is-mac'
import { StepDialog } from './StepDialog'
import { assistantSteps } from '@capi/shared/assistant-steps'
import type {
  AssistantDevice,
  AssistantStep,
  ConnectWay,
} from '@capi/shared/assistant-steps'
import { WAY_ICONS } from './ways'

export type { ConnectWay }

function useDevice(): AssistantDevice {
  const isMobile = useIsMobile()
  if (isMac()) return 'mac'
  return isMobile ? 'phone' : 'other'
}

/** A step as a big tile: blue with ✓ once done, white with + while to do. */
function StepTile({
  step,
  onOpen,
}: {
  step: AssistantStep
  onOpen: () => void
}) {
  const Icon = WAY_ICONS[step.way]
  const Mark = step.done ? CheckIcon : step.stale ? RefreshCwIcon : PlusIcon
  return (
    <li className="w-[calc((100%-1.25rem)/3)] max-w-[8rem]">
      <button
        type="button"
        aria-label={step.name}
        data-done={step.done}
        onClick={onOpen}
        className={cn(
          'rounded-card focus-visible:ring-ring/50 relative flex aspect-square w-full flex-col items-center justify-center gap-2 px-1 outline-none focus-visible:ring-3',
          step.done
            ? 'bg-primary text-primary-foreground shadow-[0_14px_24px_-14px_var(--primary)]'
            : 'card-surface text-primary',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-2 right-2 grid size-[22px] place-items-center rounded-full max-[360px]:top-1 max-[360px]:right-1 max-[360px]:size-[17px] [&>svg]:size-[13px] max-[360px]:[&>svg]:size-[10px]',
            step.done ? 'text-primary bg-white' : 'bg-month-band text-primary',
          )}
        >
          <Mark strokeWidth={3} />
        </span>
        <Icon aria-hidden className="size-[30px]" strokeWidth={1.8} />
        <span
          className={cn(
            'max-w-full truncate text-[14px] font-semibold',
            !step.done && 'text-foreground',
          )}
        >
          {step.label}
        </span>
      </button>
    </li>
  )
}

/**
 * One assistant's window (« Trois grandes tuiles », the owner's choice,
 * 2026-12-30, #1788): its mark, then one tile per thing to do, this
 * device's way first, Capi's methods last for Claude. No sentence, no
 * number: a tile's colour says whether it is done; a tap opens its steps.
 */
function AssistantWindow({
  state,
  steps,
  onClose,
  onConnect,
}: {
  state: AssistantState | null
  steps: readonly AssistantStep[]
  onClose: () => void
  onConnect: (way: ConnectWay) => void
}) {
  const name = state?.assistant.name ?? ''
  return (
    <StepDialog
      open={state !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={`Connecter ${name}`}
      description={state?.connected ? 'Connecté' : 'Choisissez où'}
      quietDescription
      title={name}
      size="sm:max-w-md"
    >
      <div className="space-y-5 pb-2">
        {state && (
          <div className="grid place-items-center">
            <AssistantLogo id={state.assistant.id} size="lg" />
          </div>
        )}
        <ul
          aria-label={`Connecter ${name}`}
          className="flex justify-center gap-2.5"
        >
          {steps.map((step) => (
            <StepTile
              key={step.way}
              step={step}
              onOpen={() => {
                onClose()
                onConnect(step.way)
              }}
            />
          ))}
        </ul>
      </div>
    </StepDialog>
  )
}

/**
 * The assistants (#1054, redone #1788): one card each (`AssistantCards`); a
 * tap opens the assistant's window of tiles, and a tile its steps.
 */
export function AssistantsCard({
  states,
  remoteOn,
  skill,
  onConnect,
}: {
  states: readonly AssistantState[]
  remoteOn: boolean
  /** The Skill Claude holds (#1057), a tile of Claude's window. */
  skill: SkillState
  onConnect: (way: ConnectWay) => void
}) {
  const device = useDevice()
  const [chosen, setChosen] = useState<AssistantId | null>(null)
  const opened = states.find((state) => state.assistant.id === chosen) ?? null
  const stepsFor = (state: AssistantState) =>
    assistantSteps(state, { remoteOn, skill, device })
  return (
    <>
      <AssistantCards
        states={states}
        canConnect={(state) => stepsFor(state).length > 0}
        onSelect={setChosen}
      />
      <AssistantWindow
        state={opened}
        steps={opened ? stepsFor(opened) : []}
        onClose={() => setChosen(null)}
        onConnect={onConnect}
      />
    </>
  )
}
