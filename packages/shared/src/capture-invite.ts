import type { AnnouncementSurface } from './announcements'
import { addDays } from './days'

/*
 * The invitation to « Saisie automatique » (#1866): a ready-made message on
 * the blue screen of the admin's messages (#1850) that comes by itself, on
 * an iPhone only, and does not insist. When it is due, on what it shows and
 * what it says, the same for the API, the web and the phone app. Nothing of
 * an amount is read nor said.
 *
 * Plain TypeScript: the API requires the compiled copy
 * (`dist/capture-invite.js`), the apps import this file.
 */

/** Its name in the apps' answers: no message of the admin's has it. */
export const CAPTURE_INVITE_ID = '00000000-0000-4000-8000-000000001866'

/** Payments note themselves from this version on: a trigger in a shortcut. */
export const CAPTURE_MIN_IOS = 27
/** « Plus tard » brings it back once, this many days later. */
export const CAPTURE_INVITE_AGAIN_DAYS = 14
/** Then never again. */
export const CAPTURE_INVITE_MAX_SHOWN = 2

/** What was already shown of it to someone. */
export interface CaptureInviteShown {
  times: number
  lastShownOn: string
  done: boolean
}

export interface CaptureInviteFacts {
  /** The day the account was made, Europe/Paris. */
  joinedOn: string
  /** An account holds at least one operation. */
  hasOperations: boolean
  /** « Quand je paie » already noted a payment. */
  works: boolean
  /** Null: never shown. */
  shown: CaptureInviteShown | null
}

/** Whether it is for someone today (Europe/Paris), wherever they are. */
export function captureInviteDue(
  { joinedOn, hasOperations, works, shown }: CaptureInviteFacts,
  today: string,
): boolean {
  if (works || !hasOperations || joinedOn >= today) return false
  if (!shown) return true
  return (
    !shown.done &&
    shown.times < CAPTURE_INVITE_MAX_SHOWN &&
    addDays(shown.lastShownOn, CAPTURE_INVITE_AGAIN_DAYS) <= today
  )
}

/**
 * Whether this device can do it. `ios` is its major version: null when a
 * browser does not tell, which the site then says in words
 * (`captureInviteNeedsIos`); the phone app always knows its own.
 */
export function captureInviteShowsOn(
  surface: AnnouncementSurface,
  ios: number | null | undefined,
): boolean {
  if (surface === 'iphone') return ios === null || isEnough(ios)
  return surface === 'app' && isEnough(ios)
}

const isEnough = (ios: number | null | undefined) =>
  typeof ios === 'number' && ios >= CAPTURE_MIN_IOS

/** The version to name on screen, when the device did not tell its own. */
export const captureInviteNeedsIos = (ios: number | null | undefined) =>
  typeof ios === 'number' ? null : CAPTURE_MIN_IOS

export const captureInviteWords = (needsIos: number | null | undefined) => ({
  title: 'Tu paies, Capi\u00a0note',
  note: `Rien à taper avec Apple\u00a0Pay.${needsIos ? ` Il faut iOS\u00a0${needsIos}.` : ''}`,
  action: 'Activer',
})

/** The purchases drawn on it, already noted: never an amount. */
export const CAPTURE_INVITE_LINES: readonly {
  icon: 'coffee' | 'basket' | 'train'
  name: string
  /** A colour of the design system, by its name in both apps. */
  tone: 'chart2' | 'chart3' | 'chart7'
}[] = [
  { icon: 'coffee', name: 'Café', tone: 'chart2' },
  { icon: 'basket', name: 'Courses', tone: 'chart3' },
  { icon: 'train', name: 'Train', tone: 'chart7' },
]
