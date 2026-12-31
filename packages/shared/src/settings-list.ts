import type { GlyphName } from './phosphor.gen'

/**
 * Réglages (#1643, the owner's « Blocs et icônes pleines », 2026-12-29): the
 * list the web and the phone app both draw, like a phone's own settings. The
 * user on top, then blocks of rows: a white icon on a solid tile, one colour
 * per block, the name, what is set now on the right. The theme has no row:
 * it is in Compte, which the user on top opens (#1858).
 */
export type SettingId =
  | 'security'
  | 'notifications'
  | 'modules'
  | 'capture'
  | 'tools'
  | 'categories'
  | 'rules'
  | 'contacts'
  | 'cars'
  | 'words'
  | 'users'
  | 'data'
  | 'privacy'

export type SettingTone = 'blue' | 'violet' | 'orange' | 'green'

export const SETTINGS: Record<SettingId, { label: string; glyph: GlyphName }> =
  {
    security: { label: 'Sécurité', glyph: 'shield-check' },
    notifications: { label: 'Notifications', glyph: 'bell' },
    modules: { label: 'Modules', glyph: 'squares-four' },
    capture: { label: 'Saisie automatique', glyph: 'lightning' },
    /**
     * The keys a script reads Capi with, no matter of security (#1780): a row
     * only while « Assistant IA » is off, the Assistants page lists them else.
     */
    tools: { label: 'Outils connectés', glyph: 'plugs-connected' },
    categories: { label: 'Catégories', glyph: 'tag' },
    rules: { label: 'Règles', glyph: 'funnel' },
    contacts: { label: 'Contacts', glyph: 'users' },
    cars: { label: 'Voitures', glyph: 'car' },
    words: { label: 'Mes mots', glyph: 'quotes' },
    users: { label: 'Utilisateurs', glyph: 'users-three' },
    data: { label: 'Mes données', glyph: 'database' },
    privacy: { label: 'Confidentialité', glyph: 'eye' },
  }

export interface SettingBlock {
  /** Said to a screen reader; the block has no title on screen. */
  label: string
  tone: SettingTone
  items: readonly SettingId[]
}

const BLOCKS: readonly SettingBlock[] = [
  {
    label: 'Moi',
    tone: 'blue',
    items: ['security', 'notifications'],
  },
  {
    label: 'Mon Capi',
    tone: 'violet',
    items: ['modules', 'capture', 'tools'],
  },
  {
    label: 'Classement',
    tone: 'orange',
    items: ['categories', 'rules', 'contacts', 'cars', 'words'],
  },
  { label: 'Données', tone: 'green', items: ['data', 'privacy'] },
]

/** The admin account holds no money (#704): nothing that reads data. */
const ADMIN_BLOCKS: readonly SettingBlock[] = [
  { label: 'Moi', tone: 'blue', items: ['security'] },
  { label: 'Administration', tone: 'green', items: ['users'] },
]

/** The blocks a user sees; `hidden` leaves some rows out. */
export function settingBlocks({
  admin,
  hidden = [],
}: {
  admin: boolean
  /** « Voitures » without its module, « Outils connectés » with « Assistant IA ». */
  hidden?: readonly SettingId[]
}): SettingBlock[] {
  return (admin ? ADMIN_BLOCKS : BLOCKS)
    .map((block) => ({
      ...block,
      items: block.items.filter((id) => !hidden.includes(id)),
    }))
    .filter((block) => block.items.length > 0)
}

/** What is set now, on a row's right. */
export interface SettingValue {
  words: string
  /** It asks for something. */
  warn?: boolean
}

/** The themes, three pictures to tap in Compte (#1858). */
export const THEME_TITLE = 'Apparence'

export const THEME_WORDS = {
  light: 'Clair',
  dark: 'Sombre',
  auto: 'Système',
} as const

/** Where this device's notifications stand, `undefined` when it has none. */
export function pushValue(state: string | undefined): SettingValue | undefined {
  if (state === 'on') return { words: 'Activées' }
  if (state === 'off') return { words: 'Coupées' }
  if (state === 'denied') return { words: 'Bloquées' }
  return undefined
}

/** « 1 chose à faire » while the data is closed here or no code was kept. */
export const securityValue = (
  state: 'ok' | 'locked' | 'key' | undefined,
): SettingValue | undefined =>
  state && state !== 'ok' ? { words: '1 chose à faire', warn: true } : undefined

/** « 11 activés », sub-modules counted. */
export function modulesValue(
  modules: readonly { enabled: boolean }[] | null | undefined,
): SettingValue | undefined {
  if (!modules) return undefined
  const on = modules.filter((module) => module.enabled).length
  return { words: `${on} activé${on > 1 ? 's' : ''}` }
}
