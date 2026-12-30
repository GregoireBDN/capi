import type { AssistantId, AssistantState, SkillState } from './assistants'

/*
 * What an assistant's card and window show (#1788, the web and the phone
 * app): one step per way in, then for Claude Capi's methods (the Skill,
 * #497). A step is done once an access made through it still works.
 */

/** A way in: a key on a computer, an assistant's connector, the Skill. */
export type ConnectWay =
  | 'mac'
  | 'connector'
  | 'skill'
  | 'chatgpt'
  | 'gemini-cli'
  | 'gemini-app'

/** The device the page is open on, to offer its way in first. */
export type AssistantDevice = 'mac' | 'phone' | 'other'

interface Way {
  way: ConnectWay
  /** A word, under the tile's icon. */
  label: string
  /** Its full name, for screen readers. */
  name: string
  /** The device it suits best: offered first there. */
  device?: AssistantDevice
}

const WAYS: Record<AssistantId, readonly Way[]> = {
  claude: [
    { way: 'mac', label: 'Mac', name: 'Claude sur ce Mac', device: 'mac' },
    {
      way: 'connector',
      label: 'Téléphone',
      name: 'Claude sur le téléphone et claude.ai',
      device: 'phone',
    },
  ],
  chatgpt: [
    { way: 'chatgpt', label: 'chatgpt.com', name: 'ChatGPT sur chatgpt.com' },
  ],
  gemini: [
    {
      way: 'gemini-cli',
      label: 'Terminal',
      name: 'Gemini CLI sur ce Mac',
      device: 'mac',
    },
    {
      way: 'gemini-app',
      label: 'Appli',
      name: 'L’appli Gemini, pas encore disponible en France',
      device: 'phone',
    },
  ],
}

/** The ways that go through the remote connector. */
const REMOTE_WAYS: ReadonlySet<ConnectWay> = new Set([
  'connector',
  'chatgpt',
  'gemini-app',
])

/** Whether a way goes through the connector (a site, then a phone's app). */
export const isRemoteWay = (way: ConnectWay) => REMOTE_WAYS.has(way)

/** The Skill's words (#1057): whether claude.ai holds Capi's methods. */
const SKILL_NAMES: Record<SkillState, string> = {
  current: 'à jour',
  old: 'à mettre à jour',
  none: 'pas encore signalé par Claude',
}

/** One thing to do for an assistant: a way in, or Capi's methods. */
export interface AssistantStep {
  way: ConnectWay
  label: string
  name: string
  done: boolean
  /** Done once, to do again (a newer Skill). */
  stale?: boolean
}

/**
 * An assistant's steps: its ways in, this device's first, the connectors'
 * only while remote access is on, then Capi's methods for Claude. None: the
 * assistant cannot connect on this server.
 */
export function assistantSteps(
  state: AssistantState,
  {
    remoteOn,
    skill,
    device,
  }: { remoteOn: boolean; skill: SkillState; device: AssistantDevice },
): AssistantStep[] {
  const steps: AssistantStep[] = WAYS[state.assistant.id]
    .filter(({ way }) => remoteOn || !REMOTE_WAYS.has(way))
    .sort((a, b) => Number(b.device === device) - Number(a.device === device))
    .map((way) => ({
      way: way.way,
      label: way.label,
      name: `${way.name}${way.device === device ? ', cet appareil' : ''}`,
      done: REMOTE_WAYS.has(way.way) ? state.byConnector : state.byKey,
    }))
  if (state.assistant.id === 'claude' && steps.length > 0) {
    steps.push({
      way: 'skill',
      label: 'Méthodes',
      name: `Le Skill Capi, ${SKILL_NAMES[skill]}`,
      done: skill === 'current',
      stale: skill === 'old',
    })
  }
  return steps
}
