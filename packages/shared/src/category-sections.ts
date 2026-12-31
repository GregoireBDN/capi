import { pickableCategories } from './categories'
import { CATEGORY_PALETTE, FAMILY_COLORS } from './palette'
import type { TransactionKind } from './transaction-labels'

/** Lowercase, without accents, for a search among names. */
export function searchable(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

/** What of a category the sections read. */
export interface SectionCategory {
  id: string
  name: string
  kind: TransactionKind
  color: string | null
  archivedAt: string | null
}

export interface CategorySection<T> {
  kind: TransactionKind
  title: string
  categories: T[]
}

/** The families in the order they are read (#1722), grey last. */
const FAMILIES: readonly string[] = [
  FAMILY_COLORS.eating,
  FAMILY_COLORS.home,
  FAMILY_COLORS.leisure,
  FAMILY_COLORS.moving,
  FAMILY_COLORS.bank,
  ...CATEGORY_PALETTE.map(({ value }) => value).filter(
    (color) => color !== FAMILY_COLORS.other,
  ),
]

/** A colour of the user's own comes after the families, before the grey. */
function familyRank(color: string | null): number {
  if (color === null || color === FAMILY_COLORS.other) return FAMILIES.length + 1
  const at = FAMILIES.indexOf(color)
  return at === -1 ? FAMILIES.length : at
}

/** Those of a colour together, then by name. */
function byFamily(a: SectionCategory, b: SectionCategory): number {
  return (
    familyRank(a.color) - familyRank(b.color) ||
    (a.color ?? '').localeCompare(b.color ?? '') ||
    a.name.localeCompare(b.name, 'fr')
  )
}

const TITLES: Record<TransactionKind, string> = {
  expense: 'Dépenses',
  income: 'Revenus',
  transfer: 'Virements',
}

/** What the sign says most often comes first. */
const ORDER_IN: readonly TransactionKind[] = ['income', 'expense', 'transfer']
const ORDER_OUT: readonly TransactionKind[] = ['expense', 'transfer', 'income']

/**
 * The categories a picker shows, a section for each kind (#1834, the owner's
 * « Rien à choisir »): the kind is never asked, the category says it. Money
 * in filed in an expense category is a refund of it, so those are under
 * « Remboursement de… ». An empty section is left out.
 */
export function categorySections<T extends SectionCategory>(
  categories: readonly T[],
  {
    moneyIn = false,
    kinds = ORDER_OUT,
    value = null,
    query = '',
  }: {
    /** What is filed is money in. */
    moneyIn?: boolean
    /** The kinds offered, all three without it. */
    kinds?: readonly TransactionKind[]
    /** The chosen one, shown even archived. */
    value?: string | null
    /** Only the names that hold it. */
    query?: string
  } = {},
): CategorySection<T>[] {
  const wanted = searchable(query)
  const shown = pickableCategories(categories, value).filter(({ name }) =>
    searchable(name).includes(wanted),
  )
  return (moneyIn ? ORDER_IN : ORDER_OUT)
    .filter((kind) => kinds.includes(kind))
    .map((kind) => ({
      kind,
      title: moneyIn && kind === 'expense' ? 'Remboursement de…' : TITLES[kind],
      categories: shown
        .filter((category) => category.kind === kind)
        .sort(byFamily),
    }))
    .filter((section) => section.categories.length > 0)
}

/**
 * The kinds a new entry offers: the one chosen over the amount, but money in
 * is an income or a refund, told by its category (#1834).
 */
export function entryKinds(
  kind: TransactionKind,
  moneyIn: boolean,
): readonly TransactionKind[] {
  return moneyIn && kind !== 'transfer' ? ['income', 'expense'] : [kind]
}
