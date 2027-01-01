import type { AccountKind } from './dashboard'
import type { GlyphName } from './phosphor.gen'

/**
 * Each account type's icon, the same everywhere in the app and on the web
 * (the owner's « Blanches sur couleur pleine », 2027-01-01): a solid Phosphor
 * icon, white on its type's full colour (`ACCOUNT_TONES`). The modules of
 * Réglages take theirs here too, so a PEA never has two.
 */
export const ACCOUNT_GLYPHS: Record<AccountKind, GlyphName> = {
  checking: 'credit-card',
  savings: 'piggy-bank',
  meal_voucher: 'fork-knife',
  gift_card: 'gift',
  employee_savings: 'briefcase',
  brokerage: 'chart-bar',
  securities: 'globe-hemisphere-west',
  life_insurance: 'umbrella',
  crypto: 'currency-btc',
}

/**
 * The 256 × 256 box cut to what these icons fill: they then take as much of
 * their disc as the thin icons beside them.
 */
export const ACCOUNT_GLYPH_BOX = '16 16 224 224'
