import type { AccountKind } from './dashboard'
import { ACCOUNT_TONES } from './tones'
import type { FamilyTone } from './tones'

/**
 * The tile left of a page's title, the same in the app and on the web
 * (#1636): its corner for a side of 1, whatever its size, so it stays one
 * shape on the narrowest phones and in the folded header.
 */
export const PAGE_TILE_CORNER = 0.35

/**
 * The full colour of an account's tile, its icon white on it. The cash blue
 * is the page tile's own: two blues that close would read as a mistake.
 */
export function accountTileTone(type: AccountKind): 'primary' | FamilyTone {
  const tone = ACCOUNT_TONES[type]
  return tone === 'chart1' ? 'primary' : tone
}
