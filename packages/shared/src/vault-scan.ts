/**
 * The closed vault's face scan (the owner's « Cadre », 2026-12-26): what the
 * web and the phone app both draw and how long each step lasts, so the two
 * stay one drawing (#1544).
 */

/** What the vault is doing: shut, checking, said yes. */
export type VaultPhase = 'closed' | 'checking' | 'ok'

/** The frame closes on the face at least this long, so the scan reads. */
export const VAULT_SCAN_MIN_MS = 600
/** The green ring and its tick, before the folders take over. */
export const VAULT_OK_MS = 560

/** The square the drawing is made in. */
export const VAULT_SCAN_BOX = 184
/** The widest the drawing gets on a page. */
export const VAULT_SCAN_MAX_WIDTH = 300

/** The four corners of the frame. */
export const VAULT_SCAN_CORNERS = [
  'M30 66V46a16 16 0 0 1 16-16h20',
  'M118 30h20a16 16 0 0 1 16 16v20',
  'M154 118v20a16 16 0 0 1-16 16h-20',
  'M66 154H46a16 16 0 0 1-16-16v-20',
]
/** The eyes, the nose and the smile. */
export const VAULT_SCAN_FACE = [
  'M72 74v12',
  'M112 74v12',
  'M92 76v22h-7',
  'M70 112c12 12 32 12 44 0',
]
/** The yes: a ring around the middle and its tick. */
export const VAULT_SCAN_RING_RADIUS = 58
export const VAULT_SCAN_TICK = 'M64 94l19 19 38-42'

/** How small the frame gets: breathing at rest, closed on the face. */
export const VAULT_SCAN_BREATH = 0.955
export const VAULT_SCAN_GRIP = 0.86
/** One breath in, and one squeeze while the vault checks. */
export const VAULT_SCAN_BREATH_MS = 2400
export const VAULT_SCAN_GRIP_MS = 620
