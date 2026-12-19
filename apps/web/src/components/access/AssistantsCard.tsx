import { ItemRow, useIsMobile } from '@capi/ui'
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

/** Where it is connected (a laptop, a phone) and « il y a 2 h »; nothing when not (its « Connecter » says it). */
function StateLine({ state, now }: { state: AssistantState; now: Date }) {
  if (!state.connected) return null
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
      {state.lastSeen ? formatAge(state.lastSeen, now) : 'Connecté'}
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

/** A step of an assistant's sheet, numbered in Claude's (two steps). */
function StepTitle({ n, children }: { n?: number; children: string }) {
  return (
    <h3 className="flex items-center gap-2 text-[15px] font-bold">
      {n !== undefined && (
        <span
          aria-hidden
          className="bg-primary text-primary-foreground grid size-6 place-items-center rounded-full text-[13px]"
        >
          {n}
        </span>
      )}
      {children}
    </h3>
  )
}

/**
 * « Le Skill » in Claude's sheet (#497, #1057), its step 2: what Claude does
 * without it and with it, in concrete words (the owner found « le Skill
 * apprend à Claude » vague), then the Skill and its state.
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
      <StepTitle n={2}>Lui apprendre Capi</StepTitle>
      <p className="text-muted-foreground text-[14px] leading-snug">
        Sans le Skill, Claude lit vos chiffres mais improvise. Avec, il suit les
        méthodes de Capi : le bilan du mois, l’import d’un relevé, le classement
        par règles.
      </p>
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
          subtitle="Un fichier pour Claude"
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
  const isClaude = state?.assistant.id === 'claude'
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
      <div className="space-y-5">
        <div className="space-y-1">
          <StepTitle n={isClaude ? 1 : undefined}>Le connecter</StepTitle>
          <p className="text-muted-foreground text-[14px] leading-snug">
            {name} pourra lire vos comptes, et classer si vous l’autorisez.
          </p>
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
        </div>
        {isClaude ? (
          <SkillBlock skill={skill} onOpen={() => connect('skill')} />
        ) : (
          <p className="text-muted-foreground text-[14px] leading-snug">
            Les méthodes de Capi (bilan, import, classement) lui arrivent avec
            la connexion.
          </p>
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
                    size="sm"
                    muted={muted}
                    connected={state.connected}
                  />
                }
                title={assistant.name}
                subtitle={<StateLine state={state} now={now} />}
                trailing={
                  state.connected || muted ? undefined : (
                    <span className="bg-primary text-primary-foreground shrink-0 rounded-full px-2.5 py-1.5 text-[13px] font-semibold @[340px]:px-3 @[340px]:text-[14px]">
                      Connecter
                    </span>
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
