import type { GlyphName } from './phosphor.gen'
import { RECOVERY_KEY_WORDS } from './security'
import type { SettingTone } from './settings-list'

/**
 * Réglages › Sécurité (#1644, the owner's « Une question, puis des noms »,
 * 2026-12-29, after « 4 sur 5, ça veut rien dire »): one question on top,
 * gone once settled, then a name a line and one word on its right. The web
 * page and the phone app draw the same rows.
 */
export const SECURITY_ROWS = {
  password: { label: 'Mot de passe', glyph: 'password' },
  faceId: { label: 'Sans mot de passe', glyph: 'fingerprint' },
  /** The door of the app on this phone, the app only (#1332). */
  lock: { label: 'Verrouiller l’application', glyph: 'fingerprint' },
  email: { label: 'Code par e-mail', glyph: 'envelope-simple' },
  /** The same row once an authenticator app gives the codes. */
  totp: { label: 'Code d’une app', glyph: 'device-mobile' },
  recovery: { label: 'Code de secours', glyph: 'key' },
  devices: { label: 'Mes appareils', glyph: 'devices' },
  /** Scripts and other tools that read Capi (#1053). */
  tools: { label: 'Outils connectés', glyph: 'plugs-connected' },
} as const satisfies Record<string, { label: string; glyph: GlyphName }>

export type SecurityRowId = keyof typeof SECURITY_ROWS

/** How I come in, then what is connected: one colour a block. */
export const SECURITY_BLOCKS = {
  entry: { label: 'Me connecter', tone: 'blue' },
  connected: { label: 'Connectés à mon compte', tone: 'violet' },
} as const satisfies Record<string, { label: string; tone: SettingTone }>

/** The panel of the code asked after the password. */
export const SECOND_STEP_TITLE = 'Code à la connexion'

/** The one thing to do, asked as a question; nothing once all is fine. */
export const SECURITY_QUESTIONS = {
  ok: null,
  locked: {
    title: 'Ouvrir tes données sur cet appareil\u00a0?',
    action: 'Ouvrir',
  },
  key: {
    title: RECOVERY_KEY_WORDS.create.title,
    action: 'Créer mon code de secours',
  },
} as const

/** The word on a row's right. */
export const SECURITY_WORDS = {
  on: 'Activé',
  add: 'Ajouter',
  linked: 'Lié',
  link: 'Lier',
  kept: 'Gardé',
} as const
