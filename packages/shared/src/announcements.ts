import { captureInviteWords } from './capture-invite'
import { RECOVERY_KEY_WORDS } from './security'

/**
 * The messages the admin shows some users at their next opening of Capi
 * (#1850): the lists, the limits and the rules the admin site, the web, the
 * phone app, the API and the database share. Who is concerned is told by
 * facts of an account only (it has the code, it was opened in the app),
 * never by anything of someone's money.
 *
 * Plain TypeScript: the API requires the compiled copy
 * (`dist/announcements.js`), the apps import this file.
 */

/** What the message is; the first two are ready-made. */
export const ANNOUNCEMENT_KINDS = {
  app: 'L’app est là',
  code: 'Le code',
  text: 'Mon message',
} as const
export type AnnouncementKind = keyof typeof ANNOUNCEMENT_KINDS
/** What the blue screen can show: `capture` comes by itself (#1866). */
export const SHOWN_KINDS = ['app', 'code', 'text', 'capture'] as const
export type ShownKind = (typeof SHOWN_KINDS)[number]

/** Who it is for. `away` and `picked` name people, one by one. */
export const ANNOUNCEMENT_AUDIENCES = {
  everyone: 'Tout le monde',
  testers: 'Testeurs',
  without_app: 'Ceux qui n’ont pas l’app',
  without_code: 'Ceux qui n’ont pas le code',
  away: 'Ceux qui ne viennent plus',
  picked: 'Je choisis',
} as const
export type AnnouncementAudience = keyof typeof ANNOUNCEMENT_AUDIENCES

/**
 * The audiences kept as a list of people the day it is sent: whoever no
 * longer comes is here again the moment the message could be shown.
 */
export const NAMED_AUDIENCES = ['away', 'picked'] as const
export const isNamedAudience = (audience: AnnouncementAudience): boolean =>
  (NAMED_AUDIENCES as readonly string[]).includes(audience)

/** Once, or once a day until it is done. */
export const ANNOUNCEMENT_REPEATS = {
  once: 'Une fois',
  daily: 'Chaque jour',
} as const
export type AnnouncementRepeat = keyof typeof ANNOUNCEMENT_REPEATS

/** Where the key of a written message leads: pages no module closes. */
export const ANNOUNCEMENT_PAGES = {
  statements: { name: 'Relevés', action: 'Voir mes relevés' },
  budget: { name: 'Budget', action: 'Voir mon budget' },
  accounts: { name: 'Comptes', action: 'Voir mes comptes' },
  notifications: { name: 'Notifications', action: 'Voir les notifications' },
  modules: { name: 'Modules', action: 'Voir les modules' },
} as const
export type AnnouncementPage = keyof typeof ANNOUNCEMENT_PAGES

/** Where Capi is being opened: what a message can offer there. */
export const ANNOUNCEMENT_SURFACES = [
  'app',
  'iphone',
  'computer',
  'other',
] as const
export type AnnouncementSurface = (typeof ANNOUNCEMENT_SURFACES)[number]

export const ANNOUNCEMENT_TITLE_MAX = 40
export const ANNOUNCEMENT_BODY_MAX = 120
/** The picture of a written message: one JPEG, shrunk where it is picked. */
export const ANNOUNCEMENT_IMAGE_MAX_BYTES = 300 * 1024
export const ANNOUNCEMENT_IMAGE_MIN_SIDE = 32
export const ANNOUNCEMENT_IMAGE_MAX_SIDE = 1200
/** A message is never shown longer than this. */
export const ANNOUNCEMENT_MAX_DAYS = 90
/** One that ended is deleted, with who saw it, after this many days. */
export const ANNOUNCEMENT_KEPT_DAYS = 90
/** Someone last here longer ago than this no longer comes. */
export const AWAY_AFTER_DAYS = 14

/** The lengths offered; a date can be picked instead. */
export const ANNOUNCEMENT_LENGTHS = [
  { days: 1, name: '1 jour' },
  { days: 7, name: '1 semaine' },
  { days: 30, name: '1 mois' },
] as const

/** All that is looked at of an account to know whom a message is for. */
export interface AnnouncementFacts {
  tester: boolean
  /** « Code anti-oubli » typed back. */
  hasCode: boolean
  /** Capi was opened in the phone app at least once. */
  hasApp: boolean
  away: boolean
}

export interface AnnouncementTarget {
  kind: AnnouncementKind
  audience: AnnouncementAudience
}

/**
 * Whether a message is for someone. Whatever its audience, it never offers
 * what they already have. `named`: they are in its list of people.
 */
export function concerns(
  { kind, audience }: AnnouncementTarget,
  facts: AnnouncementFacts,
  named: boolean,
): boolean {
  if (kind === 'app' && facts.hasApp) return false
  if (kind === 'code' && facts.hasCode) return false
  switch (audience) {
    case 'everyone':
      return true
    case 'testers':
      return facts.tester
    case 'without_app':
      return !facts.hasApp
    case 'without_code':
      return !facts.hasCode
    case 'away':
    case 'picked':
      return named
  }
}

/** The app is offered on an iPhone and, to scan, on a computer. */
export const showsOn = (
  kind: AnnouncementKind,
  surface: AnnouncementSurface,
): boolean => kind !== 'app' || surface === 'iphone' || surface === 'computer'

export type AnnouncementState = 'now' | 'planned' | 'over'

/** Where a message stands; `today` is the day in Europe/Paris. */
export function announcementState(
  message: { startsOn: string; endsOn: string; stoppedAt: string | null },
  today: string,
): AnnouncementState {
  if (message.stoppedAt !== null || message.endsOn < today) return 'over'
  return message.startsOn > today ? 'planned' : 'now'
}

/** Shown whole: its sides give its shape before it is drawn. */
export interface AnnouncementImage {
  /** A JPEG as a `data:` URL. */
  src: string
  width: number
  height: number
}

export interface AnnouncementText {
  kind: ShownKind
  /** The four are the written message's only. */
  title: string | null
  body: string | null
  page: AnnouncementPage | null
  /** The admin's own picture; without one, Capi draws the page's. */
  image: AnnouncementImage | null
  /** The invitation's only: the version to name, the device's own unknown. */
  needsIos?: number | null
}

export interface AnnouncementWords {
  title: string
  note: string | null
  /** The white key; null when there is nothing to do but read. */
  action: string | null
  /** The quiet way out, or the white key when it is alone. */
  close: string
}

const LATER = 'Plus tard'

/** What the blue screen says, the same in the three versions. */
export function announcementWords(
  { kind, title, body, page, needsIos }: Omit<AnnouncementText, 'image'>,
  surface: AnnouncementSurface,
): AnnouncementWords {
  if (kind === 'capture')
    return { ...captureInviteWords(needsIos), close: LATER }
  if (kind === 'code') {
    const { title: asked, note, action } = RECOVERY_KEY_WORDS.create
    return { title: asked, note, action, close: LATER }
  }
  if (kind === 'app')
    return surface === 'computer'
      ? {
          title: 'L’app est là\u00a0!',
          note: 'Scanne-le avec ton iPhone.',
          action: null,
          close: LATER,
        }
      : {
          title: 'L’app est là\u00a0!',
          note: 'Capi s’ouvre d’un doigt, avec ses notifications.',
          action: 'Installer l’app',
          close: LATER,
        }
  return {
    title: title ?? '',
    note: body,
    action: page && ANNOUNCEMENT_PAGES[page].action,
    close: page ? LATER : 'D’accord',
  }
}

/** How a message is called in the admin's list. */
export const announcementName = ({
  kind,
  title,
}: Pick<AnnouncementText, 'kind' | 'title'>): string =>
  kind === 'app'
    ? 'L’app est là\u00a0!'
    : kind === 'code'
      ? 'Code anti-oubli'
      : (title ?? '')

/** Whom a kind is usually for, chosen with it. */
export const USUAL_AUDIENCE = {
  app: 'without_app',
  code: 'without_code',
  text: 'everyone',
} as const satisfies Record<AnnouncementKind, AnnouncementAudience>
