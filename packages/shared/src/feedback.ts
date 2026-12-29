/**
 * What a tester sends about Capi (#1685): a picture of the page and a few
 * words. The lists and the limits the web, the phone app, the API and the
 * database share.
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/feedback.js`), the apps import this file.
 */

/** What it is about, in the tester's words. */
export const FEEDBACK_KINDS = {
  bug: 'Ça bugue',
  lost: 'Pas clair',
  idea: 'Une idée',
  /** Sent from an answer of the assistant (#1715), its question with it. */
  answer: 'Ça répond à côté',
} as const
export type FeedbackKind = keyof typeof FEEDBACK_KINDS
/** What can be said of a page. */
export const PAGE_FEEDBACK_KINDS = ['bug', 'lost', 'idea'] as const
export type PageFeedbackKind = (typeof PAGE_FEEDBACK_KINDS)[number]

/** Where the admin stands with it. */
export const FEEDBACK_STATES = {
  new: 'Nouveau',
  todo: 'À faire',
  done: 'Réglé',
} as const
export type FeedbackState = keyof typeof FEEDBACK_STATES

export const FEEDBACK_TEXT_MAX = 1000
/** The picture: one JPEG, a page of a tall phone at twice its size fits. */
export const FEEDBACK_PICTURE_MAX_BYTES = 400 * 1024
export const FEEDBACK_PICTURE_MIN_SIDE = 32
export const FEEDBACK_PICTURE_MAX_SIDE = 4096
export const FEEDBACK_VERSION_MAX = 40
export const FEEDBACK_DEVICE_MAX = 60
/** A settled one is deleted after this many days. */
export const FEEDBACK_SETTLED_DAYS = 90
