import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, PlusIcon } from 'lucide-react'
import type { AssistantId, AssistantState } from '@capi/shared/assistants'
import { AssistantLogo } from '#/components/brand'
import type { UpcomingId } from '#/components/brand'

const UPCOMING: readonly { id: UpcomingId; name: string }[] = [
  { id: 'mistral', name: 'Mistral' },
  { id: 'grok', name: 'Grok' },
  { id: 'deepseek', name: 'DeepSeek' },
]

/** The card's one mark: a ✓ once connected, a + while it is not. */
function StateMark({ connected }: { connected: boolean }) {
  const Icon = connected ? CheckIcon : PlusIcon
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-[30px] shrink-0 place-items-center rounded-full [&>svg]:size-[16px]',
        connected ? 'text-primary bg-white' : 'bg-month-band text-primary',
      )}
    >
      <Icon strokeWidth={2.8} />
    </span>
  )
}

/** One assistant: its mark, its name, where it is connected; a tap opens it. */
function AssistantCard({
  state,
  muted,
  onSelect,
}: {
  state: AssistantState
  muted: boolean
  onSelect: () => void
}) {
  const { assistant, connected } = state
  return (
    <li>
      <button
        type="button"
        aria-label={`${assistant.name}, ${connected ? 'connecté' : 'pas connecté'}`}
        disabled={muted}
        onClick={onSelect}
        data-connected={connected}
        className={cn(
          'rounded-card focus-visible:ring-ring/50 flex min-h-[4rem] w-full items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-3 disabled:opacity-60',
          connected
            ? 'bg-primary text-primary-foreground shadow-[0_14px_24px_-14px_var(--primary)]'
            : 'card-surface',
        )}
      >
        <AssistantLogo id={assistant.id} size="md" muted={muted} />
        <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">
          {assistant.name}
        </span>
        {!muted && <StateMark connected={connected} />}
      </button>
    </li>
  )
}

/** The well-known ones Capi does not connect yet: one pale card, greyed. */
function Soon() {
  return (
    <ul
      aria-label="Bientôt"
      className="rounded-card bg-card/55 flex min-h-[3.2rem] items-center gap-2 px-4 py-2"
    >
      <li
        aria-hidden
        className="text-muted-foreground min-w-0 flex-1 text-[15px] font-medium"
      >
        Bientôt
      </li>
      {UPCOMING.map(({ id, name }) => (
        <li key={id} aria-label={`${name}, bientôt`}>
          <AssistantLogo
            id={id}
            size="sm"
            muted
            className="size-[30px] rounded-[9px] [&>svg]:size-[17px]"
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * « Une carte par assistant » (the owner's choice, 2026-12-30, #1788, in
 * place of the « Réseau » drawing): one card each, all blue with a ✓ once it
 * is connected, white with a + while it is not (where it is connected is
 * said by its window's tiles); then the ones to come in one pale card.
 */
export function AssistantCards({
  states,
  canConnect,
  onSelect,
}: {
  states: readonly AssistantState[]
  /** Whether it has a way in on this server. */
  canConnect: (state: AssistantState) => boolean
  onSelect: (id: AssistantId) => void
}) {
  return (
    <div className="space-y-2">
      <ul aria-label="Assistants" className="space-y-2">
        {states.map((state) => (
          <AssistantCard
            key={state.assistant.id}
            state={state}
            muted={!canConnect(state)}
            onSelect={() => onSelect(state.assistant.id)}
          />
        ))}
      </ul>
      <Soon />
    </div>
  )
}
