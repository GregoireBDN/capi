import { cn } from '@capi/ui/lib/utils'
import { useState } from 'react'
import {
  BookOpenIcon,
  CheckIcon,
  GemIcon,
  GlobeIcon,
  LaptopIcon,
  MessageCircleIcon,
  SmartphoneIcon,
  SparklesIcon,
  TerminalIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatAge } from './access-labels'
import type { AssistantId, AssistantState, SkillState } from './assistants'

/** How Claude connects: this Mac, the phone and claude.ai, the Skill. */
export type ClaudeWay = 'mac' | 'connector' | 'skill'

/** How Gemini connects (#1056): its CLI on this Mac, the app's connector. */
export type GeminiWay = 'gemini-cli' | 'gemini-app'

/** A way in: Claude's, ChatGPT's connector on chatgpt.com (#1055), Gemini's. */
export type ConnectWay = ClaudeWay | 'chatgpt' | GeminiWay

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

interface Way {
  way: ConnectWay
  icon: LucideIcon
  label: string
  /** Its full name, for screen readers. */
  name: string
  /** A short limit shown under its label (« Pas en France »). */
  note?: string
  /** Its note's colour: a state to act on, or done. */
  tone?: 'warning' | 'success'
}

/** The Skill tile's note (#1057): whether claude.ai holds Capi's methods. */
const SKILL_NOTES: Record<
  SkillState,
  { note: string; name: string; tone?: Way['tone'] }
> = {
  current: { note: 'À jour', name: 'à jour', tone: 'success' },
  old: { note: 'À mettre à jour', name: 'à mettre à jour', tone: 'warning' },
  none: { note: 'Pas installé', name: 'pas encore signalé par Claude' },
}

/** The Skill's way in, with its state under its label. */
function withSkillState(ways: readonly Way[], skill: SkillState): Way[] {
  const { note, name, tone } = SKILL_NOTES[skill]
  return ways.map((way) =>
    way.way === 'skill'
      ? { ...way, note, tone, name: `${way.name}, ${name}` }
      : way,
  )
}

const CLAUDE_WAYS: readonly Way[] = [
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

const CHATGPT_WAYS: readonly Way[] = [
  {
    way: 'chatgpt',
    icon: GlobeIcon,
    label: 'Sur chatgpt.com',
    name: 'ChatGPT sur chatgpt.com',
  },
]

const GEMINI_WAYS: readonly Way[] = [
  {
    way: 'gemini-cli',
    icon: TerminalIcon,
    label: 'Gemini CLI',
    name: 'Gemini CLI sur ce Mac',
  },
  {
    way: 'gemini-app',
    icon: GlobeIcon,
    label: 'Appli Gemini',
    name: 'L’appli Gemini, pas encore disponible en France',
    note: 'Pas en France',
  },
]

/** The ways that go through the remote connector. */
const REMOTE_WAYS: ReadonlySet<ConnectWay> = new Set([
  'connector',
  'chatgpt',
  'gemini-app',
])

const WAYS: Record<AssistantId, readonly Way[]> = {
  claude: CLAUDE_WAYS,
  chatgpt: CHATGPT_WAYS,
  gemini: GEMINI_WAYS,
}

/** Each assistant's ways in; the connectors' only while remote access is on. */
export function waysOf(id: AssistantId, remoteOn: boolean): readonly Way[] {
  return WAYS[id].filter(({ way }) => remoteOn || !REMOTE_WAYS.has(way))
}

/** An assistant's ways in, as tall keys side by side. */
function Ways({
  ways,
  onConnect,
}: {
  ways: readonly Way[]
  onConnect: (way: ConnectWay) => void
}) {
  return (
    <div className="flex gap-2">
      {ways.map(({ way, icon: Icon, label, name, note, tone }) => (
        <button
          key={way}
          type="button"
          aria-label={name}
          onClick={() => onConnect(way)}
          className="glass-bar text-foreground focus-visible:ring-ring/50 flex min-h-[76px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[14px] px-1 text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-3"
        >
          <Icon aria-hidden className="text-primary size-[24px]" />
          {label}
          {note && (
            <span
              className={cn(
                '-mt-1 text-[12px] font-normal',
                tone === 'warning'
                  ? 'text-warning-foreground dark:text-warning font-semibold'
                  : tone === 'success'
                    ? 'text-success'
                    : 'text-muted-foreground',
              )}
            >
              {note}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

/** One assistant's mark, name and state: a button that shows its ways in. */
function AssistantTile({
  state,
  now,
  muted,
  selected,
  onSelect,
}: {
  state: AssistantState
  now: Date
  /** Greyed and not selectable: it has no way in on this server. */
  muted: boolean
  selected: boolean
  onSelect: () => void
}) {
  const { assistant } = state
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={muted}
      onClick={onSelect}
      className="focus-visible:ring-ring/50 flex w-full flex-col items-center gap-1 rounded-[14px] py-1 text-center outline-none focus-visible:ring-3"
    >
      <span
        className={cn(
          'rounded-full p-[3px] ring-2 ring-transparent transition-shadow',
          selected && 'ring-primary',
        )}
      >
        <AssistantMark
          id={assistant.id}
          size={56}
          muted={muted}
          connected={state.connected}
        />
      </span>
      <span
        className={cn(
          'text-[15px] font-semibold whitespace-nowrap',
          muted && 'text-muted-foreground',
        )}
      >
        {assistant.name}
      </span>
      <span
        className={cn(
          'text-[13px] leading-tight text-balance',
          state.connected ? 'text-success' : 'text-muted-foreground',
        )}
      >
        {stateLabel(state, now).replace(/^Connecté · /, '')}
      </span>
    </button>
  )
}

/** « Connecter X » and its ways in. */
function ConnectBlock({
  name,
  ways,
  onConnect,
}: {
  name: string
  ways: readonly Way[]
  onConnect: (way: ConnectWay) => void
}) {
  if (ways.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground px-1 text-sm font-medium">
        Connecter {name}
      </p>
      <Ways ways={ways} onConnect={onConnect} />
    </div>
  )
}

/**
 * The assistants (#1054, the owner's « B · Trois pastilles »): one card,
 * each assistant's mark side by side, a ✓ on the connected ones, its name
 * and its last use (or « Bientôt »); touching a mark shows that
 * assistant’s ways in below (#1055, « Pastilles-onglets »).
 */
export function AssistantsCard({
  states,
  remoteOn,
  skill,
  onConnect,
}: {
  states: readonly AssistantState[]
  remoteOn: boolean
  /** The Skill Claude holds (#1057), told under « Le Skill ». */
  skill: SkillState
  onConnect: (way: ConnectWay) => void
}) {
  const now = new Date()
  const [chosen, setChosen] = useState<AssistantId>('claude')
  const shown = states.filter((state) => state.assistant.id === chosen)
  return (
    <div className="glass-card rounded-card space-y-4 p-3">
      <ul aria-label="Assistants" className="grid grid-cols-3 gap-2">
        {states.map((state) => (
          <li key={state.assistant.id}>
            <AssistantTile
              state={state}
              now={now}
              muted={waysOf(state.assistant.id, remoteOn).length === 0}
              selected={state.assistant.id === chosen}
              onSelect={() => setChosen(state.assistant.id)}
            />
          </li>
        ))}
      </ul>
      {shown.map(({ assistant }) => (
        <ConnectBlock
          key={assistant.id}
          name={assistant.name}
          ways={withSkillState(waysOf(assistant.id, remoteOn), skill)}
          onConnect={onConnect}
        />
      ))}
    </div>
  )
}
