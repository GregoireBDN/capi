import { cn } from '@capi/ui/lib/utils'
import {
  BookOpenIcon,
  CheckIcon,
  GemIcon,
  LaptopIcon,
  MessageCircleIcon,
  SmartphoneIcon,
  SparklesIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatAge } from './access-labels'
import type { AssistantId, AssistantState } from './assistants'

/** How Claude connects: this Mac, the phone and claude.ai, the Skill. */
export type ClaudeWay = 'mac' | 'connector' | 'skill'

/** Each assistant's mark: an icon on its own colour, never its logo. */
const MARKS: Record<AssistantId, { icon: LucideIcon; colour: string }> = {
  claude: { icon: SparklesIcon, colour: 'var(--warning)' },
  chatgpt: { icon: MessageCircleIcon, colour: 'var(--success)' },
  gemini: { icon: GemIcon, colour: 'var(--info)' },
}

/** An assistant's round mark, greyed while it can't connect yet. */
export function AssistantMark({
  id,
  muted,
  size = 40,
  connected,
}: {
  id: AssistantId
  muted?: boolean
  size?: 40 | 56
  connected?: boolean
}) {
  const { icon: Icon, colour } = MARKS[id]
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid shrink-0 place-items-center rounded-full',
        size === 56
          ? 'size-[56px] [&>svg]:size-[26px]'
          : 'size-[40px] [&>svg]:size-[20px]',
        muted && 'bg-muted text-muted-foreground/70',
      )}
      style={
        muted
          ? undefined
          : {
              color: colour,
              background: `color-mix(in oklab, ${colour} 16%, var(--card))`,
            }
      }
    >
      <Icon />
      {connected && (
        <span className="bg-success text-success-foreground ring-card absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center rounded-full ring-2 [&>svg]:size-[12px]">
          <CheckIcon strokeWidth={3} />
        </span>
      )}
    </span>
  )
}

/** « Connecté · il y a 2 h », « Pas connecté » or « Bientôt ». */
export function stateLabel(state: AssistantState, now: Date): string {
  if (!state.assistant.available) return 'Bientôt'
  if (!state.connected) return 'Pas connecté'
  return state.lastSeen
    ? `Connecté · ${formatAge(state.lastSeen, now)}`
    : 'Connecté'
}

const WAYS: readonly {
  way: ClaudeWay
  icon: LucideIcon
  label: string
  /** Its full name, for screen readers. */
  name: string
}[] = [
  { way: 'mac', icon: LaptopIcon, label: 'Sur Mac', name: 'Claude sur ce Mac' },
  {
    way: 'connector',
    icon: SmartphoneIcon,
    label: 'Sur mobile',
    name: 'Claude sur le téléphone et claude.ai',
  },
  {
    way: 'skill',
    icon: BookOpenIcon,
    label: 'Le Skill',
    name: 'Le Skill Capi',
  },
]

/** Claude's ways in, as three keys (the connector's only while remote access is on). */
function ClaudeWays({
  remoteOn,
  onConnect,
}: {
  remoteOn: boolean
  onConnect: (way: ClaudeWay) => void
}) {
  return (
    <div className="flex gap-2">
      {WAYS.filter(({ way }) => way !== 'connector' || remoteOn).map(
        ({ way, icon: Icon, label, name }) => (
          <button
            key={way}
            type="button"
            aria-label={name}
            onClick={() => onConnect(way)}
            className="glass-bar text-foreground focus-visible:ring-ring/50 flex min-h-[76px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[14px] px-1 text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-3"
          >
            <Icon aria-hidden className="text-primary size-[24px]" />
            {label}
          </button>
        ),
      )}
    </div>
  )
}

/**
 * The assistants (#1054, the owner's « B · Trois pastilles »): one card,
 * each assistant's mark side by side, a ✓ on the connected ones, its name
 * and its last use (or « Bientôt »); then Claude's ways in, titled.
 */
export function AssistantsCard({
  states,
  remoteOn,
  onConnect,
}: {
  states: readonly AssistantState[]
  remoteOn: boolean
  onConnect: (way: ClaudeWay) => void
}) {
  const now = new Date()
  return (
    <div className="glass-card rounded-card space-y-4 p-3">
      <ul aria-label="Assistants" className="grid grid-cols-3 gap-2">
        {states.map((state) => (
          <li
            key={state.assistant.id}
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <AssistantMark
              id={state.assistant.id}
              size={56}
              muted={!state.assistant.available}
              connected={state.connected}
            />
            <span
              className={cn(
                'text-[15px] font-semibold whitespace-nowrap',
                !state.assistant.available && 'text-muted-foreground',
              )}
            >
              {state.assistant.name}
            </span>
            <span
              className={cn(
                'text-[13px] leading-tight text-balance',
                state.connected ? 'text-success' : 'text-muted-foreground',
              )}
            >
              {stateLabel(state, now).replace(/^Connecté · /, '')}
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-2">
        <p className="text-muted-foreground px-1 text-sm font-medium">
          Connecter Claude
        </p>
        <ClaudeWays remoteOn={remoteOn} onConnect={onConnect} />
      </div>
    </div>
  )
}
