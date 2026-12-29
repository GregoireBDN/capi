import type { DocumentKind } from './documents'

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
 * from its sheet's head, at a sheet's width, to its place, while the empty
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
/**
 * One sheet, drawn from the folder's left and top: the head of a block of
 * the open vault (its kind's disc and a line for its name), so a sheet
 * reads as the block it becomes. It is short enough to stay inside the
 * closed folder, and never rises past the open flap's edge.
 */
export const VAULT_SHEET = {
  left: 22,
  top: 32,
  width: 186,
  height: 134,
  radius: 12,
  disc: { left: 12, top: 11, size: 30, icon: 17 },
  line: { left: 52, top: 22, width: 84, height: 8 },
} as const

/** The flap's angle, in degrees: at rest it rocks up to the first. */
export const VAULT_FLAP = { rest: -14, open: -42 } as const
/**
 * The three sheets, back to front, one per kind the empty vault offers (the
 * owner's « Les trois rangements », 2026-12-29, over a straight pile, a fan
 * and a single sheet: he found the three tilted sheets « un peu bizarres »
 * once out). Always straight; how far each is lifted, in pixels, at rest,
 * peeking (the top of the idle rocking) and out, one head above the next.
 */
export const VAULT_SHEETS = [
  { kind: 'bank_statement', rest: 4, peek: -4, out: -88 },
  { kind: 'payslip', rest: 11, peek: 6, out: -41 },
  { kind: 'other', rest: 18, peek: 17, out: 6 },
] as const satisfies readonly {
  kind: DocumentKind
  rest: number
  peek: number
  out: number
}[]

/**
 * Where the `index`-th block leaves from, under the drawing's top: the
 * middle of its own sheet's head. The first is the key above the kinds,
 * which leaves with the first sheet; the blocks past the third leave the
 * front one.
 */
export function flyMouth(index: number): number {
  const at = Math.min(Math.max(index - 1, 0), VAULT_SHEETS.length - 1)
  const { top, disc } = VAULT_SHEET
  return top + (VAULT_SHEETS[at]?.out ?? 0) + disc.top + disc.size / 2
}

/**
 * A block starts as a sheet: a sheet's width (so a wide row on a computer
 * starts as narrow as the paper it comes from), flattened, straight as the sheet is.
 */
export const VAULT_FLY_SQUASH = 0.6
/** How narrow a block of `width` starts, so it is a sheet's width. */
export const flyNarrow = (width: number) =>
  width > 0 ? Math.min(1, VAULT_SHEET.width / width) : 1

/** One rock of the idle drawing. */
export const VAULT_IDLE_MS = 2400

/** Whether an open vault follows a yes closely enough to play the flight. */
export function justArrived(saidYesAt: number | null, now: number): boolean {
  return saidYesAt !== null && now - saidYesAt < VAULT_ARRIVAL_MS
}
