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
 * the sheets rising); and, over the open vault, the empty folder fading
 * while its sheets become the vault's blocks.
 */
export type VaultPhase = 'closed' | 'ok' | 'leaving'

/**
 * The opening, reworked at the owner's ask (2026-12-28: « plus logique et
 * plus stylée… moins sloppy »), as one gesture where each move causes the
 * next: the padlock opens, the flap falls and the sheets rise one behind
 * the other, then each sheet becomes a block of the open vault, growing
 * from the folder's mouth at a sheet's width to its place, while the empty
 * folder shrinks back and fades where it stands. Nothing overshoots, tilts
 * wide or sinks.
 */
/** The flap falls open and the sheets rise, before the blocks take over. */
export const VAULT_OK_MS = 420
/** The blocks start leaving this long before the sheets have settled. */
export const VAULT_HANDOFF_MS = 80
/** How late each sheet starts, back to front, as a share of that time. */
export const VAULT_SHEET_LAG = [0.22, 0.11, 0] as const
/** The sheets fade as the blocks leave them; the folder shrinks and fades. */
export const VAULT_SHEETS_FADE_MS = 160
export const VAULT_LEAVE_MS = 280
export const VAULT_LEAVE_DELAY_MS = 60
export const VAULT_LEAVE_SCALE = 0.9
/** One block's way from the folder's mouth to its place. */
export const VAULT_FLY_MS = 520
/** A strong ease out: fast off the folder, settling without passing. */
export const VAULT_FLY_CURVE = [0.22, 1, 0.36, 1] as const
/**
 * When the `index`-th block leaves, after the first: the gaps shrink (65,
 * 55, 45… ms) and the blocks past the sixth leave with it, so a long list
 * never queues.
 */
export function flyDelay(index: number): number {
  const step = Math.min(index, 6)
  return 70 * step - 5 * step * step
}
/** An open vault shown within this long of the yes plays the flight. */
export const VAULT_ARRIVAL_MS = 1500

/** The drawing's box, and where its top sits under the page's head. */
export const VAULT_FOLDER_WIDTH = 230
export const VAULT_FOLDER_HEIGHT = 190
export const VAULT_FOLDER_TOP = 56
/** Where the folders fly from: the folder's mouth, from the drawing's top. */
export const VAULT_FOLDER_MOUTH = 64

/**
 * A block starts as a sheet: a sheet's width (so a wide row on a computer
 * starts as narrow as the paper it comes from), flattened, barely tilted.
 */
export const VAULT_SHEET_WIDTH = 182
export const VAULT_FLY_SQUASH = 0.6
export const flyTilt = (index: number) => (index % 2 ? 3 : -3)
/** A wide block tilts less: the same slant over its length, not more. */
export const flyTiltFor = (index: number, width: number) =>
  flyTilt(index) * flyNarrow(width)
/** How narrow a block of `width` starts, so it is a sheet's width. */
export const flyNarrow = (width: number) =>
  width > 0 ? Math.min(1, VAULT_SHEET_WIDTH / width) : 1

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
