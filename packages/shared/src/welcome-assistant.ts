/**
 * « Demande à ton IA », the end of the welcome (#1910, the owner,
 * 2027-01-01: « quand tu as rentré tous tes comptes […] la connexion avec un
 * agent genre Claude, ChatGPT ou Gemini », « si on ne peut pas encore le
 * faire, tu mets bientôt disponible »). Only an assistant seen working on a
 * real account can be touched here.
 */

import { ASSISTANTS } from './assistants'
import type { AssistantId } from './assistants'

/**
 * Claude alone for now. ChatGPT was never tried for real: the public host
 * does not let OpenAI's servers in (docs/runbooks/remote-mcp.md § 3). Google
 * opens the Gemini app's custom apps in the United States only. Both keep
 * their way in on Menu › Assistants, for who wants to try.
 */
const READY: ReadonlySet<AssistantId> = new Set(['claude'])

export const WELCOME_ASSISTANTS: readonly {
  id: AssistantId
  name: string
  ready: boolean
}[] = ASSISTANTS.map(({ id, name }) => ({ id, name, ready: READY.has(id) }))

export const WELCOME_SOON = 'Bientôt disponible'

/** What one can ask, as bubbles: no figure, they are only questions. */
export const WELCOME_ASKS = [
  'Combien en restos ?',
  'Combien mettre de côté ?',
  'Quel abonnement arrêter ?',
] as const

/** Where a connector is added in Claude. */
export const CLAUDE_CONNECTORS = 'https://claude.ai/customize/connectors'

/** Linking Claude: three short steps, the address under the second. */
export const WELCOME_CONNECT = {
  title: 'Relie Claude',
  done: 'Claude est relié',
  steps: [
    'Sur un ordinateur, ouvre les connecteurs de Claude.',
    'Ajoute un connecteur personnalisé et colle cette adresse.',
    'Capi s’ouvre : touche «\u00a0Autoriser\u00a0».',
  ],
  address: 'Adresse',
  /** The server keeps remote access off (a preview, staging). */
  off: 'L’accès à distance est éteint ici.',
} as const
