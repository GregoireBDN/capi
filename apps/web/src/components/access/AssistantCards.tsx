import { cn } from '@capi/ui/lib/utils'
import { PlusIcon } from 'lucide-react'
import type { AssistantId, AssistantState } from '@capi/shared/assistants'
import { AssistantLogo } from '#/components/brand'
import type { UpcomingId } from '#/components/brand'
import type { AssistantStep } from '@capi/shared/assistant-steps'
import { WAY_ICONS } from './ways'

const UPCOMING: readonly { id: UpcomingId; name: string }[] = [
  { id: 'mistral', name: 'Mistral' },
  { id: 'grok', name: 'Grok' },
  { id: 'deepseek', name: 'DeepSeek' },
]

/** A step's round: full blue once done, pale while it is still to do. */
function StepDisc({ step }: { step: AssistantStep }) {
  const Icon = WAY_ICONS[step.way]
  return (
    <span
      data-done={step.done}
      className={cn(
        'grid size-[30px] shrink-0 place-items-center rounded-full [&>svg]:size-[15px]',
        step.done
          ? 'bg-primary text-primary-foreground'
          : 'bg-month-band text-primary/55',
      )}
    >
      <Icon />
    </span>
  )
}

/** One assistant: its mark, its name, where it is connected; a tap opens it. */
function AssistantCard({
  state,
  steps,
  onSelect,
}: {
  state: AssistantState
  steps: readonly AssistantStep[]
  onSelect: () => void
}) {
  const { assistant, connected } = state
  const muted = steps.length === 0
  return (
    <li>
      <button
        type="button"
        aria-label={`${assistant.name}, ${connected ? 'connecté' : 'pas connecté'}`}
        disabled={muted}
        onClick={onSelect}
        className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-[4.4rem] w-full items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-3 disabled:opacity-60"
      >
        <AssistantLogo id={assistant.id} size="md" muted={muted} />
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">
          {assistant.name}
        </span>
        {connected ? (
          <span aria-hidden className="flex shrink-0 gap-1.5">
            {steps.map((step) => (
              <StepDisc key={step.way} step={step} />
            ))}
          </span>
        ) : (
          !muted && (
            <span
              aria-hidden
              className="bg-month-band text-primary inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full pr-3 pl-2 text-[14px] font-semibold [&>svg]:size-3.5"
            >
              <PlusIcon strokeWidth={2.6} />
              <span className="cap-trim">Connecter</span>
            </span>
          )
        )}
      </button>
    </li>
  )
}

/** The well-known ones Capi does not connect yet, greyed on one line. */
function Soon() {
  return (
    <ul
      aria-label="Bientôt"
      className="flex items-center justify-center gap-2 py-1"
    >
      <li
        aria-hidden
        className="text-muted-foreground mr-1 text-[12px] font-semibold tracking-wider uppercase"
      >
        Bientôt
      </li>
      {UPCOMING.map(({ id, name }) => (
        <li key={id} aria-label={`${name}, bientôt`}>
          <AssistantLogo
            id={id}
            size="sm"
            muted
            className="size-[32px] rounded-[10px] [&>svg]:size-[18px]"
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * « Une carte par assistant » (the owner's choice, 2026-12-30, #1788, in
 * place of the « Réseau » drawing): one card each, its rounds saying where
 * it is connected (this Mac, the phone, Capi's methods), « + Connecter »
 * while it is not; then the ones to come on one greyed line.
 */
export function AssistantCards({
  states,
  stepsFor,
  onSelect,
}: {
  states: readonly AssistantState[]
  stepsFor: (state: AssistantState) => readonly AssistantStep[]
  onSelect: (id: AssistantId) => void
}) {
  return (
    <div className="space-y-2">
      <ul aria-label="Assistants" className="space-y-2">
        {states.map((state) => (
          <AssistantCard
            key={state.assistant.id}
            state={state}
            steps={stepsFor(state)}
            onSelect={() => onSelect(state.assistant.id)}
          />
        ))}
      </ul>
      <Soon />
    </div>
  )
}
