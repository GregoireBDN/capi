import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  bodyFromForm,
  conditionsFromForm,
  formFromRule,
} from '@capi/shared/rule-form'
import type {
  FormErrors,
  RuleBody,
  RuleDraft,
  RuleForm,
} from '@capi/shared/rule-form'
import type { CategorizationRuleDto, CategoryDto } from '#/api/types.gen'
import {
  createRule,
  matchesQuery,
  previewQuery,
  ruleFailure,
  rulesChanged,
  updateRule,
} from './queries'

/** Id the API gives a new rule in a preview. */
const PREVIEW_RULE_ID = '00000000-0000-0000-0000-000000000000'
/** Wait after the last key before asking the API. */
const DEBOUNCE_MS = 300
const FRESH_MS = 30_000

/** Stands for a draft with nothing to ask the API yet: never sent. */
const NOTHING: RuleBody = {
  matchType: 'contains',
  labelPattern: '',
  accountId: null,
  minAmountCents: null,
  maxAmountCents: null,
  enabled: true,
  priority: 0,
  categoryId: '',
  merchant: null,
  counterpartAccountId: null,
}

/** `value` once it has stopped changing for `delay` ms (compared as JSON). */
function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  const key = JSON.stringify(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
    // `key` stands for `value`: a new object with the same content waits on.
  }, [key, delay])
  return debounced
}

/**
 * What the draft catches over 12 months (known from its word alone) and
 * what saving it would change (once it has a category), as it is typed.
 */
function useRuleEffects(
  form: RuleForm,
  rule: CategorizationRuleDto | null,
  category: CategoryDto | undefined,
) {
  const read = conditionsFromForm(form)
  const result = bodyFromForm(form, category?.kind)
  const conditions = useDebounced(
    'conditions' in read ? read.conditions : null,
    DEBOUNCE_MS,
  )
  const body = useDebounced('body' in result ? result.body : null, DEBOUNCE_MS)
  const matches = useQuery({
    ...matchesQuery(conditions ?? NOTHING),
    enabled: conditions !== null,
    placeholderData: keepPreviousData,
    staleTime: FRESH_MS,
  })
  const preview = useQuery({
    ...previewQuery({
      ...(body ?? NOTHING),
      ...(rule ? { ruleId: rule.id } : {}),
    }),
    enabled: body !== null,
    placeholderData: keepPreviousData,
  })
  const error = matches.error ?? preview.error
  return {
    matches: conditions ? matches.data : undefined,
    preview: body ? preview.data : undefined,
    /** Nothing to look for yet: no word, or an amount that is not valid. */
    idle: conditions === null,
    error: error ? ruleFailure(error) : null,
  }
}

/** The draft of a rule (#1254): its form, what it does, and its save. */
export function useRuleEditor({
  rule,
  draft,
  categories,
}: {
  rule: CategorizationRuleDto | null
  /** What a new rule starts from, after a correction (#1264). */
  draft?: RuleDraft
  categories: readonly CategoryDto[]
}) {
  const [first] = useState<RuleForm>(() => ({
    ...formFromRule(rule),
    ...draft,
  }))
  const [form, setForm] = useState(first)
  const [errors, setErrors] = useState<FormErrors>({})
  const category = categories.find((own) => own.id === form.categoryId)
  const effects = useRuleEffects(form, rule, category)

  return {
    form,
    errors,
    category,
    ...effects,
    /** The draft's id in `preview.conflicts`. */
    selfId: rule?.id ?? PREVIEW_RULE_ID,
    complete: form.labelPattern.trim() !== '' && form.categoryId !== '',
    /** Something was typed or chosen since the panel opened. */
    changed: JSON.stringify(form) !== JSON.stringify(first),
    change(patch: Partial<RuleForm>) {
      setForm((current) => ({ ...current, ...patch }))
      setErrors({})
    },
    /** Shows what is not valid; null when all is. */
    check(): FormErrors | null {
      const result = bodyFromForm(form, category?.kind)
      if (!('errors' in result)) return null
      setErrors(result.errors)
      return result.errors
    },
    /** Saves the rule as typed; only once `check` found nothing. */
    async save(): Promise<CategorizationRuleDto> {
      const result = bodyFromForm(form, category?.kind)
      if (!('body' in result)) throw new Error('rule not valid')
      const saved = await (rule
        ? updateRule(rule.id, result.body)
        : createRule(result.body))
      rulesChanged()
      return saved
    },
  }
}

export type RuleEditor = ReturnType<typeof useRuleEditor>
