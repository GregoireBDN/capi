import { DOING } from './rules/doing'
import { KNOWING } from './rules/knowing'
import type { Rule, RuleWords } from './rules/rule'

export const RULES: readonly Rule[] = [...DOING, ...KNOWING]

/** The request the words of a question say, by the first rule that fits. */
export function ruleFor(said: RuleWords): Rule | null {
  return RULES.find(({ when }) => when(said)) ?? null
}
