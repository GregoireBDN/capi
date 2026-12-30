/**
 * Categorization rules in words (#299, #1187), for the web and the phone: a
 * rule named in a sentence, its conditions, the rules by category, the
 * operations a draft catches, and why the API refused one.
 */

import type { ApiRefusal } from './crypto-sources'
import { formatCents } from './money'
import { TRANSACTION_KINDS } from './transaction-labels'
import type { TransactionKind } from './transaction-labels'

export type RuleMatchType = 'contains' | 'regex'

/** What the rules read of a saved rule. */
export interface Rule {
  id: string
  priority: number
  rank: number
  enabled: boolean
  matchType: RuleMatchType
  labelPattern: string
  accountId: string | null
  minAmountCents: number | null
  maxAmountCents: number | null
  categoryId: string
  merchant: string | null
  counterpartAccountId: string | null
}

interface RuleCategory {
  id: string
  name: string
  kind: TransactionKind
}

interface RuleAccount {
  id: string
  name: string
}

/** How a rule's pattern is matched, as the start of its sentence. */
export const MATCH_TYPE_LABELS: Record<RuleMatchType, string> = {
  contains: 'Libellé contient',
  regex: 'Libellé correspond à',
}

/** `text` between guillemets, with non-breaking spaces (French typography). */
export function quoted(text: string): string {
  return `«\u00a0${text}\u00a0»`
}

/** What names a rule: its keyword and its category. */
export type NamedRule = Pick<Rule, 'labelPattern' | 'categoryId'>

/** `« UBER » → Transport`: a rule named in a sentence. */
export function ruleName(
  rule: NamedRule | undefined,
  categories: readonly RuleCategory[],
): string {
  if (!rule) return 'une règle supprimée'
  const category = categories.find((c) => c.id === rule.categoryId)
  return `${quoted(rule.labelPattern)} → ${category?.name ?? 'catégorie inconnue'}`
}

/** The account and amount conditions in words, joined, or null. */
export function describeConditions(
  rule: Pick<Rule, 'accountId' | 'minAmountCents' | 'maxAmountCents'>,
  accounts: readonly RuleAccount[],
): string | null {
  const parts = [describeAccount(rule, accounts), describeAmount(rule)].filter(
    (part): part is string => part !== null,
  )
  return parts.length > 0 ? parts.join(' · ') : null
}

/** Amount condition in words, or null when the rule has none. */
export function describeAmount(
  rule: Pick<Rule, 'minAmountCents' | 'maxAmountCents'>,
): string | null {
  const { minAmountCents: min, maxAmountCents: max } = rule
  if (min !== null && max !== null) {
    return min === max
      ? `montant ${formatCents(min)}`
      : `entre ${formatCents(min)} et ${formatCents(max)}`
  }
  if (min !== null) return `à partir de ${formatCents(min)}`
  if (max !== null) return `jusqu’à ${formatCents(max)}`
  return null
}

/** Account condition in words, or null when the rule applies to every account. */
function describeAccount(
  rule: Pick<Rule, 'accountId'>,
  accounts: readonly RuleAccount[],
): string | null {
  if (rule.accountId === null) return null
  const account = accounts.find((a) => a.id === rule.accountId)
  return account ? `compte ${account.name}` : 'un compte supprimé'
}

export interface RuleGroup<TRule, TCategory> {
  categoryId: string
  category: TCategory | undefined
  rules: TRule[]
}

const KIND_ORDER: Record<TransactionKind, number> = Object.fromEntries(
  TRANSACTION_KINDS.map((kind, index) => [kind, index]),
) as Record<TransactionKind, number>

/**
 * The rules by target category (#299): expenses, income, then internal
 * moves, each by name; an unknown category last. Inside a group the rules
 * keep the evaluation order.
 */
export function groupRules<
  TRule extends Pick<Rule, 'categoryId' | 'rank'>,
  TCategory extends RuleCategory,
>(
  rules: readonly TRule[],
  categories: readonly TCategory[],
): RuleGroup<TRule, TCategory>[] {
  const groups = new Map<string, RuleGroup<TRule, TCategory>>()
  for (const rule of rules) {
    let group = groups.get(rule.categoryId)
    if (!group) {
      group = {
        categoryId: rule.categoryId,
        category: categories.find((c) => c.id === rule.categoryId),
        rules: [],
      }
      groups.set(rule.categoryId, group)
    }
    group.rules.push(rule)
  }
  for (const group of groups.values()) {
    group.rules.sort((a, b) => a.rank - b.rank)
  }
  return [...groups.values()].sort((a, b) => {
    if (!a.category || !b.category) {
      return a.category ? -1 : b.category ? 1 : 0
    }
    return (
      KIND_ORDER[a.category.kind] - KIND_ORDER[b.category.kind] ||
      a.category.name.localeCompare(b.category.name, 'fr')
    )
  })
}

/** A rule beside the category it files into, as the list shows it. */
export interface ListedRule<TRule, TCategory> {
  rule: TRule
  category: TCategory | undefined
}

const folded = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/**
 * The rules as one list (#1782, the owner's « Mot, flèche, bloc de couleur »):
 * the order of `groupRules`, each with its category; with something typed,
 * only those whose word, renaming or category has it.
 */
export function listRules<
  TRule extends Pick<Rule, 'categoryId' | 'rank' | 'labelPattern' | 'merchant'>,
  TCategory extends RuleCategory,
>(
  rules: readonly TRule[],
  categories: readonly TCategory[],
  search = '',
): ListedRule<TRule, TCategory>[] {
  const asked = folded(search)
  return groupRules(rules, categories).flatMap(({ category, rules: own }) =>
    own
      .filter(
        (rule) =>
          asked === '' ||
          [rule.labelPattern, rule.merchant ?? '', category?.name ?? ''].some(
            (text) => folded(text).includes(asked),
          ),
      )
      .map((rule) => ({ rule, category })),
  )
}

/** « 86 fois », « Jamais »: what a rule caught over 12 months. */
export function ruleUse(count: number): string {
  return count === 0 ? 'Jamais' : `${count} fois`
}

/** Two rules that catch the same operations, as the API tells it. */
interface RuleConflict {
  winnerRuleId: string
  loserRuleId: string
  count: number
}

/** A conflict with its two rules. */
export interface RuleOverlap<TRule> {
  winner: TRule
  loser: TRule
  count: number
}

/** The conflicts between rules that are still there, « À départager ». */
export function ruleOverlaps<TRule extends Pick<Rule, 'id'>>(
  conflicts: readonly RuleConflict[],
  rules: readonly TRule[],
): RuleOverlap<TRule>[] {
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  return conflicts.flatMap((conflict) => {
    const winner = byId.get(conflict.winnerRuleId)
    const loser = byId.get(conflict.loserRuleId)
    return winner && loser ? [{ winner, loser, count: conflict.count }] : []
  })
}

/** « 86 opérations », the first words of an overlap's card. */
export function overlapCount(count: number): string {
  return `${count} ${count > 1 ? 'opérations' : 'opération'}`
}

/** What follows `overlapCount`: both rules catch them. */
export const OVERLAP_WORDS = 'ont les deux mots'

/** An overlap for a screen reader: who wins, and what a tap does. */
export function overlapSentence(
  { winner, loser, count }: RuleOverlap<NamedRule>,
  categories: readonly RuleCategory[],
): string {
  return `${overlapCount(count)} ${count > 1 ? 'correspondent' : 'correspond'} aussi à la règle ${ruleName(loser, categories)} : ${ruleName(winner, categories)} l’emporte.`
}

/** A rule's row under its category: the rarer facts, on one short line. */
export function ruleDetails(
  rule: Rule,
  accounts: readonly RuleAccount[],
): string[] {
  const destination =
    rule.counterpartAccountId === null
      ? null
      : (accounts.find((a) => a.id === rule.counterpartAccountId)?.name ?? null)
  return [
    rule.enabled ? null : 'Désactivée',
    describeConditions(rule, accounts),
    destination ? `vers ${destination}` : null,
  ].filter((part): part is string => part !== null)
}

/** An operation a draft catches, as the API lists it. */
interface CaughtOperation {
  id: string
  categoryId: string | null
}

/** A caught operation, and where it goes once the rule is saved. */
export type RuleOperation<TMatched, TChanged> = (TMatched | TChanged) & {
  /** Undefined: it stays where it is. */
  next?: string | null
}

/**
 * The operations to show for a draft: those saving the rule would move,
 * then those it files already, then the ones another rule or the owner
 * filed.
 */
export function ruleOperations<
  TMatched extends CaughtOperation,
  TChanged extends CaughtOperation & { nextCategoryId: string | null },
>(
  matched: readonly TMatched[],
  changed: readonly TChanged[],
  categoryId: string,
): RuleOperation<TMatched, TChanged>[] {
  const moving = changed.map((operation) => ({
    ...operation,
    next: operation.nextCategoryId,
  }))
  const moved = new Set(moving.map((operation) => operation.id))
  const others = matched.filter((operation) => !moved.has(operation.id))
  return [
    ...moving,
    ...others.filter((operation) => operation.categoryId === categoryId),
    ...others.filter((operation) => operation.categoryId !== categoryId),
  ]
}

/** « 3 opérations reclassées. », after the rules were applied. */
export function reclassified(updated: number): string {
  if (updated === 0) return 'Aucune opération n’a changé'
  return `${updated} ${updated > 1 ? 'opérations reclassées' : 'opération reclassée'}`
}

/** Why the API refused a rule, when it said so; null for any other failure. */
export function ruleRefusal(refusal: ApiRefusal | null): string | null {
  if (refusal?.status === 404) return 'Cette règle n’existe plus'
  if (refusal?.status !== 400) return null
  const message = refusal.apiMessage ?? ''
  if (message.includes('regular expression')) {
    return 'Expression régulière invalide'
  }
  if (message.includes('letter or digit')) {
    return 'Mettez au moins un mot'
  }
  if (message.includes('minAmountCents')) {
    return 'Le minimum est trop grand'
  }
  if (message.includes('overRuleId') || message.includes('exactly once')) {
    return 'Les règles ont changé, rechargez la page'
  }
  if (message.includes('categoryId')) return 'Cette catégorie n’existe plus'
  if (message.includes('accountId')) return 'Ce compte n’existe plus'
  return 'Vérifiez ce qui est saisi'
}
