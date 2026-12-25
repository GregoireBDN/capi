import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type {
  CategorizationRuleDto,
  CategoryDto,
  CreateCategorizationRuleDto,
} from '#/api/types.gen'
import { SECOND_MS } from '@capi/shared/durations'
import { ruleErrorMessage } from './errors'
import {
  createRule,
  ruleMatchesQuery,
  rulePreviewQuery,
  rulesKey,
  updateRule,
} from './queries'
import {
  bodyFromForm,
  conditionsFromForm,
  formFromRule,
} from '@capi/shared/rule-form'
import type { FormErrors, RuleDraft, RuleForm } from '@capi/shared/rule-form'

/** Id the API gives a new rule in a preview. */
const PREVIEW_RULE_ID = '00000000-0000-0000-0000-000000000000'

/** Wait after the last keystroke before asking the API. */
const DEBOUNCE_MS = 300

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
    ...ruleMatchesQuery(conditions ?? { labelPattern: '' }),
    enabled: conditions !== null,
    placeholderData: keepPreviousData,
    staleTime: 30 * SECOND_MS,
  })
  const preview = useQuery({
    ...rulePreviewQuery(
      body
        ? { ...body, ...(rule ? { ruleId: rule.id } : {}) }
        : { labelPattern: '', categoryId: '' },
    ),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const error = matches.error ?? preview.error
  return {
    matches: conditions ? matches.data : undefined,
    preview: body ? preview.data : undefined,
    /** Nothing to look for yet: no word, or an amount that is not valid. */
    idle: conditions === null,
    error: error ? ruleErrorMessage(error) : null,
  }
}

/** The draft of a rule (#1254): its form, what it does, and its save. */
export function useRuleEditor({
  rule,
  draft,
  categories,
  onSaved,
}: {
  rule: CategorizationRuleDto | null
  draft?: RuleDraft
  categories: readonly CategoryDto[]
  onSaved: (rule: CategorizationRuleDto) => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<RuleForm>(() => ({
    ...formFromRule(rule),
    ...draft,
  }))
  const [errors, setErrors] = useState<FormErrors>({})
  const category = categories.find((c) => c.id === form.categoryId)
  const effects = useRuleEffects(form, rule, category)

  const save = useMutation({
    mutationFn: (body: Required<CreateCategorizationRuleDto>) =>
      rule ? updateRule(rule.id, body) : createRule(body),
    onSuccess: async (saved) => {
      onSaved(saved)
      await queryClient.invalidateQueries({ queryKey: rulesKey })
    },
  })

  return {
    form,
    errors,
    category,
    ...effects,
    /** The draft's id in `preview.conflicts`. */
    selfId: rule?.id ?? PREVIEW_RULE_ID,
    complete: form.labelPattern.trim() !== '' && form.categoryId !== '',
    saving: save.isPending,
    saveError: save.error ? ruleErrorMessage(save.error) : null,
    change(patch: Partial<RuleForm>) {
      setForm((current) => ({ ...current, ...patch }))
      setErrors({})
      save.reset()
    },
    /** Shows what is not valid; null when all is. */
    check(): FormErrors | null {
      const result = bodyFromForm(form, category?.kind)
      if (!('errors' in result)) return null
      setErrors(result.errors)
      return result.errors
    },
    save() {
      const result = bodyFromForm(form, category?.kind)
      if ('body' in result) save.mutate(result.body)
    },
  }
}

export type RuleEditor = ReturnType<typeof useRuleEditor>
