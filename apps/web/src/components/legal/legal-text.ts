/** A paragraph, a bullet list, or a link on its own line. */
export type LegalBlock =
  | string
  | { list: readonly string[] }
  | { link: string; href: string }

/** One question of a legal page, folded under its title. */
export type LegalSection = {
  id: string
  title: string
  blocks: readonly LegalBlock[]
}
