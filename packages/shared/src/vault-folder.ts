/**
 * The closed vault's folder (the owner's « Dossier », 2026-12-28, chosen
 * over a frosted pane, a padlock and a slider, after the face scan of
 * 2026-12-26): a blue folder whose sheets stick out, the one thing on the
 * page, with an « Ouvrir » key under it. What the web and the phone app both draw and
 * how long each step lasts, so the two stay one drawing (#1544).
 */

/**
 * What the vault is doing: shut, also while it asks who is there (only the
 * « Ouvrir » key waits; the owner, 2026-12-28: the animation starts once
 * Face ID, the code or the password has passed); said yes (the flap down,
 * the sheets rising); and, over the open vault, the folder sinking away
 * while the folders fly out of it.
 */
export type VaultPhase = 'closed' | 'ok' | 'leaving'

/** The flap falls open and the sheets rise, before the folders take over. */
export const VAULT_OK_MS = 380
/** The folder sinks and fades under the folders flying out. */
export const VAULT_LEAVE_MS = 420
/** One folder's flight from the drawing to its place, and the gap to the next. */
export const VAULT_FLY_MS = 620
export const VAULT_FLY_GAP_MS = 60
/** The flight's curve: it passes its place a little, then settles. */
export const VAULT_FLY_CURVE = [0.3, 1.25, 0.5, 1] as const
/** An open vault shown within this long of the yes plays the flight. */
export const VAULT_ARRIVAL_MS = 1500

/** The drawing's box, and where its top sits under the page's head. */
export const VAULT_FOLDER_WIDTH = 230
export const VAULT_FOLDER_HEIGHT = 190
export const VAULT_FOLDER_TOP = 56
/** Where the folders fly from: the folder's mouth, from the drawing's top. */
export const VAULT_FOLDER_MOUTH = 64

/** How small a flying block starts, and how tilted, one side then the other. */
export const VAULT_FLY_SCALE = 0.3
export const flyTilt = (index: number) => (index % 2 ? 9 : -9)

/** The flap's angle, in degrees: at rest it rocks up to the first. */
export const VAULT_FLAP = { rest: -14, open: -58 } as const
/**
 * The three sheets, back to front: tilt in degrees and lift in pixels at
 * rest, peeking (the top of the idle rocking), and flown once it said yes.
 */
export const VAULT_SHEETS = [
  { rest: [-7, -6], peek: [-9, -14], out: [-12, -70] },
  { rest: [5, -12], peek: [7, -20], out: [10, -84] },
  { rest: [0, -2], peek: [0, -2], out: [0, -98] },
] as const
/** One rock of the idle drawing. */
export const VAULT_IDLE_MS = 2400

/** Whether an open vault follows a yes closely enough to play the flight. */
export function justArrived(saidYesAt: number | null, now: number): boolean {
  return saidYesAt !== null && now - saidYesAt < VAULT_ARRIVAL_MS
}
