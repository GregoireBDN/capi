import type { SelectCategory } from '#/categories/categories.schema'
import type { RuleSet } from '#/categories/rule-store'
import {
  type CategorizableTransaction,
  type CategorizationResult,
  categorize,
} from './categorize'
import { knownCategory } from './known-merchants'

/** How a transaction is filed: by a rule, or by Capi's own list (#1567). */
export type Filing = Omit<CategorizationResult, 'ruleId'> & {
  /** Null when Capi's list filed it. */
  ruleId: string | null
  /** Filed by Capi's list: a rule may still take it over. */
  autoFiled: boolean
}

type Categories = RuleSet['categoriesById']

/** The categories by slug, computed once for a batch. */
const slugs = new WeakMap<Categories, Map<string, SelectCategory>>()

function bySlug(categories: Categories): Map<string, SelectCategory> {
  let found = slugs.get(categories)
  if (!found) {
    found = new Map([...categories.values()].map((c) => [c.slug, c]))
    slugs.set(categories, found)
  }
  return found
}

/**
 * Files one transaction: the user's rules first (`categorize`), then Capi's
 * own list of known names (`knownCategory`), in the default category it
 * says, unless the user deleted or archived it. Null when neither knows it.
 */
export function fileTransaction(
  tx: CategorizableTransaction,
  { rules, categoriesById }: RuleSet,
): Filing | null {
  const ruled = categorize(tx, rules, categoriesById)
  if (ruled) return { ...ruled, autoFiled: false }
  const slug = knownCategory(tx.rawLabel, tx.amountCents)
  const category = slug === null ? undefined : bySlug(categoriesById).get(slug)
  if (!category || category.archivedAt !== null) return null
  return {
    categoryId: category.id,
    kind: category.kind,
    ruleId: null,
    autoFiled: true,
    merchant: tx.merchant,
    counterpartAccountId: null,
  }
}
