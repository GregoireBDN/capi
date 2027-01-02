import type { SettingsTileLook } from '#/components/settings'

/** One line of a list, with the words that say what it is about in bold. */
export type LegalItem = string | { lead: string; text: string }

/** A paragraph, a bullet list, or a link on its own line. */
export type LegalBlock =
  | string
  | { list: readonly LegalItem[] }
  | { link: string; href: string }

/** One question of a legal page, folded under its icon and title. */
export type LegalSection = SettingsTileLook & {
  id: string
  title: string
  blocks: readonly LegalBlock[]
}
