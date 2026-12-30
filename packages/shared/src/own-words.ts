/**
 * The user's own words (#1712): « la salle » is Basic-Fit once they said so.
 * What a word can name, as the web and the phone app list it, and what the
 * conversation says of it.
 */

import { searchRank } from './search-everything'
import type { SearchItem } from './search-everything'

/** What the API keeps a word for; a subscription is named by its shop. */
export type OwnWordKind =
  | 'account'
  | 'category'
  | 'envelope'
  | 'person'
  | 'shop'

/** Something a word can name: the search's own rows, and the shops. */
export type NameableItem = Pick<SearchItem, 'id' | 'name' | 'also'> & {
  readonly kind: string
}

/** Two shops may be written alike: the subscription's row is kept. */
const fold = (name: string) => name.toLocaleLowerCase('fr-FR').trim()

const GROUPS = [
  { label: 'Magasins et abonnements', kinds: ['subscription', 'shop'] },
  { label: 'Catégories', kinds: ['category'] },
  { label: 'Personnes', kinds: ['person'] },
  { label: 'Comptes', kinds: ['account'] },
  { label: 'Enveloppes', kinds: ['envelope'] },
] as const

/** Nothing typed: as many as say what the group is, the field finds more. */
const FEW = 5

export interface NameableGroup<T> {
  readonly label: string
  readonly items: readonly T[]
}

/**
 * What a word can name, by kind; those that match once something is typed,
 * the best first. Pages and operations are no name.
 */
export function nameableGroups<T extends NameableItem>(
  items: readonly T[],
  typed: string,
): NameableGroup<T>[] {
  const isTyped = typed.trim() !== ''
  return GROUPS.flatMap(({ label, kinds }) => {
    const seen = new Set<string>()
    const found = kinds
      .flatMap((kind) => items.filter((item) => item.kind === kind))
      .filter(({ name }) => {
        const isNew = !seen.has(fold(name))
        seen.add(fold(name))
        return isNew
      })
      .map((item) => ({ item, rank: isTyped ? searchRank(item, typed) : 0 }))
      .filter((one) => one.rank !== null)
      .sort((one, other) => one.rank! - other.rank!)
      .map(({ item }) => item)
      .slice(0, FEW)
    return found.length > 0 ? [{ label, items: found }] : []
  })
}

/** What is sent for a row: a shop and a subscription go by their name. */
export function namedBy({ kind, id, name }: NameableItem): {
  kind: OwnWordKind
  id: string
} {
  return kind === 'shop' || kind === 'subscription'
    ? { kind: 'shop', id: name }
    : { kind: kind as OwnWordKind, id }
}

/** What a word was taught to name, among what can be named; none once gone. */
export const namedIn = <T extends NameableItem>(
  items: readonly T[],
  { kind, thing }: { readonly kind: OwnWordKind; readonly thing: string },
): T | undefined =>
  items.find((item) => {
    const named = namedBy(item)
    return named.kind === kind && named.id === thing
  })

/** « Mes mots », in the settings, while Capi was taught none. */
export const NO_OWN_WORD = {
  title: 'Pas encore de mot',
  note: 'Expliquez-en un à Capi, il le retient',
  ask: 'Demander à Capi',
} as const

/** Under a word: what it names; put away, Capi waits for it. */
export const wordMeans = ({
  name,
  archived,
}: {
  readonly name: string
  readonly archived: boolean
}): string => (archived ? `${name}, dans les archives` : name)

/** A word whose meaning was just said, under the answer it changed. */
export interface LearntWord {
  readonly id: string
  readonly word: string
  readonly name: string
}
