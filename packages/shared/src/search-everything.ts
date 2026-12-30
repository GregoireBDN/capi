/**
 * The search that finds anything in Capi (#1570): which pages and names a
 * few typed letters stand for, and in which order they are listed. Pure, no
 * request: the web and the phone app hand it what they already loaded.
 * Operations are not matched here, they come from `GET /api/transactions`.
 */

/** The kinds of result, in the order their groups are listed. */
export const SEARCH_KINDS = [
  'page',
  'account',
  'subscription',
  'person',
  'envelope',
  'category',
] as const
export type SearchKind = (typeof SEARCH_KINDS)[number]

export const SEARCH_KIND_LABELS: Record<SearchKind, string> = {
  page: 'Pages',
  account: 'Comptes',
  subscription: 'Abonnements',
  person: 'Personnes',
  envelope: 'Enveloppes',
  category: 'Catégories',
}

/** One thing the search can open. */
export interface SearchItem {
  kind: SearchKind
  /** Unique within its kind. */
  id: string
  name: string
  /** Other words that lead to it (a page's section, a setting's old name). */
  also?: readonly string[]
}

export interface SearchGroup<T extends SearchItem> {
  kind: SearchKind
  label: string
  items: T[]
}

/** How many results one group lists. */
export const SEARCH_GROUP_LIMIT = 5

/** Lower case, without accents, words separated by single spaces. */
export function foldSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** From this many letters a typed word may sit inside a word. */
const INSIDE_FROM = 3

const BEGINS_NAME = 0
const BEGINS_WORD = 1
const INSIDE_WORD = 2
/** Added when the match is in `also`, not in the name. */
const ALSO = 3

/** How well one typed word matches a folded text; `null` when it does not. */
function wordRank(text: string, word: string): number | null {
  if (text.startsWith(word)) return BEGINS_NAME
  if (text.includes(` ${word}`)) return BEGINS_WORD
  if (word.length >= INSIDE_FROM && text.includes(word)) return INSIDE_WORD
  return null
}

/** Every typed word must match the text; the rank is the worst of them. */
function textRank(text: string, words: readonly string[]): number | null {
  let worst = BEGINS_NAME
  for (const word of words) {
    const rank = wordRank(text, word)
    if (rank === null) return null
    worst = Math.max(worst, rank)
  }
  // The whole text typed in order beats words found apart.
  return text.startsWith(words.join(' ')) ? BEGINS_NAME : worst
}

/**
 * How well an item matches what was typed: lower is better, `null` when it
 * does not match. The name counts before the other words.
 */
export function searchRank(
  item: Pick<SearchItem, 'name' | 'also'>,
  typed: string,
): number | null {
  const words = foldSearchText(typed).split(' ').filter(Boolean)
  if (words.length === 0) return null
  const byName = textRank(foldSearchText(item.name), words)
  if (byName !== null) return byName
  let best: number | null = null
  for (const other of item.also ?? []) {
    const rank = textRank(foldSearchText(other), words)
    if (rank !== null && (best === null || rank < best)) best = rank
  }
  return best === null ? null : best + ALSO
}

/**
 * The items that match, grouped by kind in the order of `SEARCH_KINDS`; in a
 * group the best match first, then by name (pages: in their list's order). A kind without a match has no
 * group, and nothing typed gives nothing.
 */
export function searchEverything<T extends SearchItem>(
  items: readonly T[],
  typed: string,
  limit: number = SEARCH_GROUP_LIMIT,
): SearchGroup<T>[] {
  const found = new Map<SearchKind, { item: T; rank: number }[]>()
  for (const item of items) {
    const rank = searchRank(item, typed)
    if (rank === null) continue
    const list = found.get(item.kind) ?? []
    list.push({ item, rank })
    found.set(item.kind, list)
  }
  const groups: SearchGroup<T>[] = []
  for (const kind of SEARCH_KINDS) {
    const list = found.get(kind)
    if (!list) continue
    // Pages keep the order of their list on a tie (the main ones first);
    // names the user gave are in alphabetical order.
    list.sort(
      (a, b) =>
        a.rank - b.rank ||
        (kind === 'page' ? 0 : a.item.name.localeCompare(b.item.name, 'fr')),
    )
    groups.push({
      kind,
      label: SEARCH_KIND_LABELS[kind],
      items: list.slice(0, limit).map((hit) => hit.item),
    })
  }
  return groups
}

/** Below this the operations' labels are not searched: one letter finds all. */
export const SEARCH_OPERATIONS_FROM = 2
/** How many operations the search lists; Opérations has the others. */
export const SEARCH_OPERATIONS_SHOWN = 5
/** How long typing must pause before the operations are asked. */
export const SEARCH_PAUSE_MS = 250

/**
 * What is owed between the owner and a person, in a few words at the end
 * of their row; nothing when all is settled. `format` writes the amount
 * (the money formatter, so « Mode discret » hides it).
 */
export function owedWords(
  owedToMeCents: number,
  iOweCents: number,
  format: (cents: number) => string,
): string | undefined {
  if (owedToMeCents > 0) return `vous doit ${format(owedToMeCents)}`
  if (iOweCents > 0) return `vous devez ${format(iOweCents)}`
  return undefined
}

/** A followed debit's cost at the end of its row: « 29,90 € par mois ». */
export function monthlyWords(
  monthlyCents: number,
  format: (cents: number) => string,
): string {
  return `${format(Math.abs(monthlyCents))} par mois`
}
