import { cn } from '@capi/ui/lib/utils'
import { LaptopIcon, PlusIcon, SmartphoneIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatAge } from './access-labels'
import { AssistantLogo } from './AssistantLogo'
import type { AssistantId, AssistantState } from './assistants'

/**
 * Where each piece sits, in % of the drawing (wide 100, high 92): Capi in
 * the middle, Claude top left, ChatGPT top right, Gemini under Capi.
 */
const CAPI = { x: 50, y: 42 }
const SPOTS: Record<AssistantId, { x: number; y: number }> = {
  claude: { x: 17, y: 12 },
  chatgpt: { x: 83, y: 12 },
  gemini: { x: 50, y: 72 },
}
const HIGH = 92

/** Whether the system asks for less motion (then the lines stay still). */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const change = () => setReduced(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return reduced
}

/** A line from Capi to an assistant: full, with dots flowing, when connected. */
function Link({
  id,
  connected,
  moving,
}: {
  id: AssistantId
  connected: boolean
  moving: boolean
}) {
  const end = SPOTS[id]
  const line = {
    x1: CAPI.x,
    y1: CAPI.y,
    x2: end.x,
    y2: end.y,
    vectorEffect: 'non-scaling-stroke' as const,
    strokeLinecap: 'round' as const,
  }
  if (!connected) {
    return (
      <line
        {...line}
        stroke="var(--muted-foreground)"
        strokeOpacity={0.4}
        strokeWidth={2}
        strokeDasharray="2 7"
      />
    )
  }
  return (
    <g>
      <line
        {...line}
        stroke="var(--primary)"
        strokeOpacity={0.3}
        strokeWidth={4}
      />
      <line
        {...line}
        stroke="var(--primary)"
        strokeWidth={4}
        strokeDasharray="0.1 11"
      >
        {moving && (
          <animate
            attributeName="stroke-dashoffset"
            from="11.1"
            to="0"
            dur="1.2s"
            repeatCount="indefinite"
          />
        )}
      </line>
    </g>
  )
}

/** Where it is connected (a laptop, a phone) and its last use. */
function Seen({ state, now }: { state: AssistantState; now: Date }) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-[13px] whitespace-nowrap">
      {state.byKey && (
        <LaptopIcon aria-label="sur l’ordinateur" className="size-3.5" />
      )}
      {state.byConnector && (
        <SmartphoneIcon
          aria-label="sur le téléphone et le site"
          className="size-3.5"
        />
      )}
      {state.lastSeen ? formatAge(state.lastSeen, now) : 'Connecté'}
    </span>
  )
}

/** One assistant on the drawing: its logo, its name, its state; a tap opens it. */
function Node({
  state,
  muted,
  now,
  onSelect,
}: {
  state: AssistantState
  muted: boolean
  now: Date
  onSelect: () => void
}) {
  const { assistant, connected } = state
  const spot = SPOTS[assistant.id]
  return (
    <li
      className="absolute w-[96px] -translate-x-1/2 -translate-y-[26px]"
      style={{ left: `${spot.x}%`, top: `${(spot.y / HIGH) * 100}%` }}
    >
      <button
        type="button"
        aria-label={`${assistant.name}, ${connected ? 'connecté' : 'pas connecté'}`}
        disabled={muted}
        onClick={onSelect}
        className="focus-visible:ring-ring/50 flex w-full flex-col items-center gap-1 rounded-[14px] py-0.5 outline-none focus-visible:ring-3 disabled:opacity-60"
      >
        <span className="relative">
          <AssistantLogo
            id={assistant.id}
            size="md"
            muted={muted}
            connected={connected}
          />
          {!connected && !muted && (
            <span
              aria-hidden
              className="bg-primary text-primary-foreground ring-card absolute -right-1 -bottom-1 grid size-[20px] place-items-center rounded-full ring-2"
            >
              <PlusIcon className="size-3" strokeWidth={3} />
            </span>
          )}
        </span>
        <span className="text-[15px] leading-tight font-semibold">
          {assistant.name}
        </span>
        {connected ? (
          <Seen state={state} now={now} />
        ) : (
          <span
            className={cn(
              'text-[13px] leading-tight font-semibold',
              muted ? 'text-muted-foreground' : 'text-primary',
            )}
          >
            Connecter
          </span>
        )}
      </button>
    </li>
  )
}

/**
 * « Réseau » (the owner's choice, 2026-12-19, after he found the rows « un
 * peu sage »): Capi in the middle and a line to each assistant, full with
 * dots flowing towards Capi when it is connected, dotted when not. Each
 * assistant is a button that opens its sheet; one with no way in on this
 * server is greyed.
 */
export function AssistantsHub({
  states,
  isMuted,
  onSelect,
}: {
  states: readonly AssistantState[]
  isMuted: (id: AssistantId) => boolean
  onSelect: (id: AssistantId) => void
}) {
  const now = new Date()
  const moving = !useReducedMotion()
  return (
    <div className="card-surface rounded-card px-2 pt-4 pb-3">
      <div className="relative mx-auto aspect-[100/115] w-full max-w-[380px] @[340px]:aspect-[100/92]">
        <svg
          aria-hidden
          viewBox={`0 0 100 ${HIGH}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          {states.map((state) => (
            <Link
              key={state.assistant.id}
              id={state.assistant.id}
              connected={state.connected}
              moving={moving}
            />
          ))}
        </svg>
        <span
          aria-hidden
          className="absolute grid size-[60px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[18px] bg-white shadow-[0_10px_24px_-12px_var(--primary)] ring-1 ring-black/5"
          style={{ left: `${CAPI.x}%`, top: `${(CAPI.y / HIGH) * 100}%` }}
        >
          <img src="/brand/capi-mark.svg" alt="" className="size-[38px]" />
        </span>
        <ul aria-label="Assistants">
          {states.map((state) => (
            <Node
              key={state.assistant.id}
              state={state}
              muted={isMuted(state.assistant.id)}
              now={now}
              onSelect={() => onSelect(state.assistant.id)}
            />
          ))}
        </ul>
      </div>
    </div>
  )
}
