import { Button, ItemRow, useIsMobile } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useState } from 'react'
import {
  BookOpenIcon,
  GlobeIcon,
  LaptopIcon,
  SmartphoneIcon,
  TerminalIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatAge } from './access-labels'
import { isMac } from './ask-phrases'
import { AssistantLogo } from './AssistantLogo'
import type { AssistantId, AssistantState, SkillState } from './assistants'
import { StepDialog } from './StepDialog'

/** How Claude connects: this Mac, the phone and claude.ai, the Skill. */
type ClaudeWay = 'mac' | 'connector' | 'skill'

/** How Gemini connects (#1056): its CLI on this Mac, the app's connector. */
type GeminiWay = 'gemini-cli' | 'gemini-app'

/** A way in: Claude's, ChatGPT's connector on chatgpt.com (#1055), Gemini's. */
export type ConnectWay = ClaudeWay | 'chatgpt' | GeminiWay

/** The device this page is open on, to offer its way in first. */
type Device = 'mac' | 'phone' | 'other'

function useDevice(): Device {
  const isMobile = useIsMobile()
  if (isMac()) return 'mac'
  return isMobile ? 'phone' : 'other'
}

interface Way {
  way: ConnectWay
  icon: LucideIcon
  label: string
  /** Its full name, for screen readers. */
  name: string
  /** Where it works, in a few words. */
  where: string
  /** The device it suits best: offered first there, « Cet appareil ». */
  device?: Device
  /** A limit said in place of `where` (« Pas en France »). */
  note?: string
}

const CLAUDE_WAYS: readonly Way[] = [
  {
    way: 'mac',
    icon: LaptopIcon,
    label: 'Sur Mac',
    name: 'Claude sur ce Mac',
    where: 'L’app Claude',
    device: 'mac',
  },
  {
    way: 'connector',
    icon: SmartphoneIcon,
    label: 'Sur mobile',
    name: 'Claude sur le téléphone et claude.ai',
    where: 'Et sur claude.ai',
    device: 'phone',
  },
]

const CHATGPT_WAYS: readonly Way[] = [
  {
    way: 'chatgpt',
    icon: GlobeIcon,
    label: 'Sur chatgpt.com',
    name: 'ChatGPT sur chatgpt.com',
    where: 'Puis l’app ChatGPT',
  },
]

const GEMINI_WAYS: readonly Way[] = [
  {
    way: 'gemini-cli',
    icon: TerminalIcon,
    label: 'Gemini CLI',
    name: 'Gemini CLI sur ce Mac',
    where: 'Le terminal',
    device: 'mac',
  },
  {
    way: 'gemini-app',
    icon: GlobeIcon,
    label: 'Appli Gemini',
    name: 'L’appli Gemini, pas encore disponible en France',
    where: 'Le site et l’app',
    note: 'Pas encore en France',
    device: 'phone',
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
function waysOf(id: AssistantId, remoteOn: boolean): readonly Way[] {
  return WAYS[id].filter(({ way }) => remoteOn || !REMOTE_WAYS.has(way))
}

/** This device's way first, the others after. */
function byDevice(ways: readonly Way[], device: Device): Way[] {
  return [...ways].sort(
    (a, b) => Number(b.device === device) - Number(a.device === device),
  )
}

/** The Skill's words (#1057): whether claude.ai holds Capi's methods. */
const SKILL_STATES: Record<
  SkillState,
  { note: string; name: string; warn?: boolean }
> = {
  current: { note: 'À jour', name: 'à jour' },
  old: { note: 'À mettre à jour', name: 'à mettre à jour', warn: true },
  none: { note: 'Pas installé', name: 'pas encore signalé par Claude' },
}

/** « Connecté · il y a 2 h » with where (a laptop, a phone), or « Pas connecté ». */
function StateLine({ state, now }: { state: AssistantState; now: Date }) {
  if (!state.connected) return <>Pas connecté</>
  return (
    <span className="inline-flex items-center gap-1.5">
      {state.byKey && (
        <LaptopIcon aria-label="sur l’ordinateur" className="size-4" />
      )}
      {state.byConnector && (
        <SmartphoneIcon
          aria-label="sur le téléphone et le site"
          className="size-4"
        />
      )}
      {state.lastSeen
        ? `Connecté · ${formatAge(state.lastSeen, now)}`
        : 'Connecté'}
    </span>
  )
}

/** One way in, as a row of the assistant's sheet. */
function WayRow({
  way,
  here,
  onConnect,
}: {
  way: Way
  here: boolean
  onConnect: (way: ConnectWay) => void
}) {
  const Icon = way.icon
  return (
    <ItemRow
      aria-label={`${way.name}${here ? ', cet appareil' : ''}`}
      leading={
        <span
          aria-hidden
          className="track-surface text-primary grid size-[40px] shrink-0 place-items-center rounded-[12px] [&>svg]:size-[20px]"
        >
          <Icon />
        </span>
      }
      title={way.label}
      subtitle={
        <span
          className={cn(
            way.note && 'text-warning-foreground dark:text-warning font-medium',
          )}
        >
          {way.note ?? way.where}
        </span>
      }
      trailing={
        here ? (
          <span className="bg-primary/12 text-primary shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold">
            Cet appareil
          </span>
        ) : undefined
      }
      onClick={() => onConnect(way.way)}
    />
  )
}

/**
 * « Le Skill » in Claude's sheet (#497, #1057): what it is in one line (the
 * connection gives the access, the Skill the methods) and its state.
 */
function SkillBlock({
  skill,
  onOpen,
}: {
  skill: SkillState
  onOpen: () => void
}) {
  const { note, name, warn } = SKILL_STATES[skill]
  return (
    <section aria-label="Le Skill" className="space-y-1">
      <h3 className="text-muted-foreground text-[13px] font-semibold">
        En plus
      </h3>
      <div className="-mx-3">
        <ItemRow
          aria-label={`Le Skill Capi, ${name}`}
          leading={
            <span
              aria-hidden
              className="track-surface text-primary grid size-[40px] shrink-0 place-items-center rounded-[12px] [&>svg]:size-[20px]"
            >
              <BookOpenIcon />
            </span>
          }
          title="Le Skill Capi"
          subtitle="Ses méthodes pour Capi"
          trailing={
            <span
              className={cn(
                'shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold',
                warn
                  ? 'bg-warning/20 text-warning-foreground dark:text-warning'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {note}
            </span>
          }
          onClick={onOpen}
        />
      </div>
      <p className="text-muted-foreground px-1 text-[13px] leading-snug">
        La connexion donne l’accès à vos comptes ; le Skill apprend à Claude
        comment s’en servir.
      </p>
    </section>
  )
}

/** One assistant's sheet: its ways in, this device's first, then the Skill. */
function AssistantSheet({
  state,
  remoteOn,
  skill,
  onClose,
  onConnect,
}: {
  state: AssistantState | null
  remoteOn: boolean
  skill: SkillState
  onClose: () => void
  onConnect: (way: ConnectWay) => void
}) {
  const device = useDevice()
  const name = state?.assistant.name ?? ''
  const ways = state
    ? byDevice(
        waysOf(state.assistant.id, remoteOn).filter(
          (way) => way.way !== 'skill',
        ),
        device,
      )
    : []
  const connect = (way: ConnectWay) => {
    onClose()
    onConnect(way)
  }
  return (
    <StepDialog
      open={state !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={`Connecter ${name}`}
      description={state?.connected ? 'Connecté' : 'Choisissez où'}
      title={name}
    >
      <div className="space-y-4">
        <section aria-label={`Connecter ${name}`} className="-mx-3">
          {ways.map((way) => (
            <WayRow
              key={way.way}
              way={way}
              here={way.device === device}
              onConnect={connect}
            />
          ))}
        </section>
        {state?.assistant.id === 'claude' && (
          <SkillBlock skill={skill} onOpen={() => connect('skill')} />
        )}
      </div>
    </StepDialog>
  )
}

/**
 * The assistants (#1054, redone 2026-12-18, the owner's « B · Une ligne par
 * IA »): one row each, its own logo, its name, connected or not with where
 * (a laptop, a phone) and its last use; « Connecter » on the ones not yet
 * connected. A tap opens its sheet: its ways in, this device's first, and
 * for Claude the Skill.
 */
export function AssistantsCard({
  states,
  remoteOn,
  skill,
  onConnect,
}: {
  states: readonly AssistantState[]
  remoteOn: boolean
  /** The Skill Claude holds (#1057), told in Claude's sheet. */
  skill: SkillState
  onConnect: (way: ConnectWay) => void
}) {
  const now = new Date()
  const [chosen, setChosen] = useState<AssistantId | null>(null)
  const opened = states.find((state) => state.assistant.id === chosen) ?? null
  return (
    <>
      <ul aria-label="Assistants" className="card-surface rounded-card py-1">
        {states.map((state) => {
          const { assistant } = state
          const muted = waysOf(assistant.id, remoteOn).length === 0
          return (
            <li key={assistant.id}>
              <ItemRow
                aria-label={`${assistant.name}, ${state.connected ? 'connecté' : 'pas connecté'}`}
                disabled={muted}
                leading={
                  <AssistantLogo
                    id={assistant.id}
                    size="md"
                    muted={muted}
                    connected={state.connected}
                  />
                }
                title={<span className="text-[17px]">{assistant.name}</span>}
                subtitle={<StateLine state={state} now={now} />}
                trailing={
                  state.connected || muted ? undefined : (
                    <Button
                      asChild
                      variant="primary"
                      size="sm"
                      className="pointer-events-none rounded-full px-3.5"
                    >
                      <span>Connecter</span>
                    </Button>
                  )
                }
                chevron={state.connected ? 'right' : 'none'}
                onClick={() => setChosen(assistant.id)}
              />
            </li>
          )
        })}
      </ul>
      <AssistantSheet
        state={opened}
        remoteOn={remoteOn}
        skill={skill}
        onClose={() => setChosen(null)}
        onConnect={onConnect}
      />
    </>
  )
}
