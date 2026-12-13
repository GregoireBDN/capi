import {
  Button,
  CategoryIcon,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  SheetSteps,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRightIcon,
  ListChecksIcon,
  SearchIcon,
  TagIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
  CreateCategorizationRuleDto,
} from '#/api/types.gen'
import { isTransactional } from '#/lib/queries'
import { CategoryPicker } from '#/components/categories'
import { describeConditions, MATCH_TYPE_LABELS } from './describe'
import { ruleErrorMessage } from './errors'
import { createRule, rulePreviewQuery, rulesKey, updateRule } from './queries'
import { bodyFromForm, conditionsFromForm, formFromRule } from './rule-form'
import type { FormErrors, RuleForm } from './rule-form'
import { RuleMatches } from './RuleMatches'
import { PREVIEW_RULE_ID, RulePreview } from './RulePreview'
import { editorSide } from '#/components/sheets'

import {
  MatchConditions,
  OutcomeSettings,
  PRIORITY_MAX,
} from './RuleEditorFields'

export { bodyFromForm, formFromRule, type RuleForm } from './rule-form'

const PATTERN_MAX = 255

/** The steps of the editor (#299): one decision per screen. */
const STEPS = ['match', 'category', 'review'] as const
type Step = (typeof STEPS)[number]

const STEP_NAMES: Record<Step, string> = {
  match: 'Quelles opérations ?',
  category: 'Classer dans',
  review: 'Vérifier',
}

interface RuleEditorSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The rule to edit, or null for a new one. */
  rule: CategorizationRuleDto | null
  /** Every saved rule, to name the ones it overlaps with. */
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  /** Once saved: the page applies the rules and offers « Annuler ». */
  onSaved: (
    rule: CategorizationRuleDto,
    previous: CategorizationRuleDto | null,
  ) => void
  /** « Supprimer la règle » (an edit only): the page confirms. */
  onDelete: (rule: CategorizationRuleDto) => void
}

/** A row of the review step that goes back to a step: label, value, ›. */
function StepLink({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:bg-muted/60 focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
    >
      <span className="min-w-0 flex-1">
        <span className="text-muted-foreground block text-xs">{label}</span>
        <span className="block break-words">{children}</span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[0.8rem] shrink-0"
      />
    </button>
  )
}

/**
 * Creates or edits a rule in three steps (#299, like the quick entry #245):
 * 1. « Quelles opérations ? »: the text the label contains, the transactions
 *    it catches listed live below; « Avancé »: regex, account, amount.
 * 2. « Classer dans »: the categories as chips, a tap moves on.
 * 3. « Vérifier »: the rule as a sentence, what applying it will change and
 *    the rules it overlaps with (« Faire gagner cette règle »); « Avancé »:
 *    destination, merchant, active, priority (the kind is the category's,
 *    #368). « Enregistrer » saves,
 *    then the page applies the rules with « Annuler ».
 * An edit opens on the third step. A bottom sheet on phones, a side sheet
 * otherwise.
 */
export function RuleEditorSheet({
  open,
  onOpenChange,
  rule,
  rules,
  categories,
  accounts,
  onSaved,
  onDelete,
}: RuleEditorSheetProps) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const stepRef = useRef<HTMLHeadingElement>(null)
  const [form, setForm] = useState<RuleForm>(() => formFromRule(rule))
  const [step, setStep] = useState<Step>(rule ? 'review' : 'match')
  const [errors, setErrors] = useState<FormErrors>({})
  const [requestError, setRequestError] = useState<string | null>(null)

  // Fresh form on every opening.
  useEffect(() => {
    if (!open) return
    setForm(formFromRule(rule))
    setStep(rule ? 'review' : 'match')
    setErrors({})
    setRequestError(null)
  }, [open, rule])

  function change(patch: Partial<RuleForm>) {
    setForm((current) => ({ ...current, ...patch }))
    setRequestError(null)
  }

  function goTo(target: Step) {
    setStep(target)
    setRequestError(null)
    // The step's heading, read out by screen readers.
    requestAnimationFrame(() => stepRef.current?.focus({ preventScroll: true }))
  }

  const category = categories.find((c) => c.id === form.categoryId)
  const conditions = conditionsFromForm(form)
  const result = bodyFromForm(form, category?.kind)
  const body = 'body' in result ? result.body : null
  const selfId = rule?.id ?? PREVIEW_RULE_ID

  const preview = useQuery({
    ...rulePreviewQuery(
      body
        ? { ...body, ...(rule ? { ruleId: rule.id } : {}) }
        : { labelPattern: '', categoryId: '' },
    ),
    enabled: open && step === 'review' && body !== null,
    staleTime: 0,
  })

  const save = useMutation({
    mutationFn: (saved: Required<CreateCategorizationRuleDto>) =>
      rule ? updateRule(rule.id, saved) : createRule(saved),
    onSuccess: async (saved) => {
      onOpenChange(false)
      onSaved(saved, rule)
      await queryClient.invalidateQueries({ queryKey: rulesKey })
    },
    onError: (error) => setRequestError(ruleErrorMessage(error)),
  })

  function next() {
    if (step === 'match') {
      if ('errors' in conditions) {
        setErrors(conditions.errors)
        return
      }
      setErrors({})
      goTo(form.categoryId ? 'review' : 'category')
      return
    }
    if (step === 'category') {
      if (!form.categoryId) {
        setErrors({ categoryId: 'Choisissez une catégorie.' })
        return
      }
      setErrors({})
      goTo('review')
      return
    }
    if ('errors' in result) {
      setErrors(result.errors)
      goTo(
        result.errors.labelPattern || result.errors.amount
          ? 'match'
          : 'category',
      )
      return
    }
    save.mutate(result.body)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    next()
  }

  const stepIndex = STEPS.indexOf(step)
  const accountChoices = accounts.filter(
    (account) =>
      account.id === form.accountId ||
      (isTransactional(account) && !account.archivedAt),
  )
  const filesTransfers = category?.kind === 'transfer'
  const destinationChoices = accounts.filter(
    (account) =>
      account.id === form.counterpartAccountId ||
      (!account.archivedAt && account.id !== form.accountId),
  )
  const conditionsSummary = [
    form.matchType === 'regex' ? 'expression régulière' : null,
    describeConditions(
      'conditions' in conditions
        ? conditions.conditions
        : {
            accountId: form.accountId || null,
            minAmountCents: null,
            maxAmountCents: null,
          },
      accounts,
    ),
  ]
    .filter(Boolean)
    .join(' · ')
  const outcomeSummary = [
    form.merchant.trim() ? `renommé « ${form.merchant.trim()} »` : null,
    form.enabled ? null : 'désactivée',
    form.priority !== 0 ? `priorité ${form.priority}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const sentence = `${MATCH_TYPE_LABELS[form.matchType]} « ${form.labelPattern.trim()} »`

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className="flex flex-col gap-0 overflow-hidden"
        onOpenAutoFocus={(event) => {
          // The step's heading, never a field: no keyboard on phones.
          event.preventDefault()
          stepRef.current?.focus({ preventScroll: true })
        }}
      >
        <form
          noValidate
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SheetBar
            titleRef={stepRef}
            title={rule ? 'Modifier la règle' : 'Nouvelle règle'}
            description={`Étape ${stepIndex + 1} sur ${STEPS.length} : ${STEP_NAMES[step]}`}
            steps={
              <SheetSteps
                current={step}
                onSelect={(key) => goTo(key as Step)}
                steps={[
                  {
                    key: 'match',
                    label: 'Opérations',
                    icon: <SearchIcon aria-hidden />,
                  },
                  {
                    key: 'category',
                    label: 'Catégorie',
                    icon: <TagIcon aria-hidden />,
                    disabled: form.labelPattern.trim() === '',
                  },
                  {
                    key: 'review',
                    label: 'Vérifier',
                    icon: <ListChecksIcon aria-hidden />,
                    disabled:
                      form.labelPattern.trim() === '' || !form.categoryId,
                  },
                ]}
              />
            }
            onBack={
              stepIndex > 0 ? () => goTo(STEPS[stepIndex - 1]) : undefined
            }
            action={
              <SheetBarAction
                type="submit"
                label={step === 'review' ? 'Enregistrer' : 'Suivant'}
                icon={
                  step === 'review' ? undefined : (
                    <ChevronRightIcon aria-hidden strokeWidth={2.6} />
                  )
                }
                loading={step === 'review' && save.isPending}
                disabled={
                  (step === 'match' && form.labelPattern.trim() === '') ||
                  (step === 'category' && !form.categoryId)
                }
              />
            }
          />
          {step === 'category' && (
            <>
              <p className="text-muted-foreground shrink-0 px-4 pt-3 text-sm break-words">
                {sentence}
              </p>
              <CategoryPicker
                categories={categories}
                value={form.categoryId || null}
                onPick={(categoryId) => {
                  change({ categoryId })
                  setErrors({})
                  goTo('review')
                }}
                headerExtra={
                  errors.categoryId && (
                    <p role="alert" className="text-destructive text-sm">
                      {errors.categoryId}
                    </p>
                  )
                }
              />
            </>
          )}
          <div
            data-sheet-scroll=""
            hidden={step === 'category'}
            className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-4"
          >
            {step === 'match' && (
              <>
                <Field data-invalid={errors.labelPattern ? true : undefined}>
                  <FieldLabel htmlFor={`${id}-pattern`}>
                    {form.matchType === 'regex'
                      ? 'Le libellé correspond à'
                      : 'Le libellé contient'}
                  </FieldLabel>
                  <Input
                    id={`${id}-pattern`}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={PATTERN_MAX}
                    placeholder={
                      form.matchType === 'regex'
                        ? 'Ex. : ^PRLV .*EDF'
                        : 'Ex. : UBER EATS'
                    }
                    value={form.labelPattern}
                    aria-invalid={errors.labelPattern ? true : undefined}
                    onChange={(event) =>
                      change({ labelPattern: event.target.value })
                    }
                    className={
                      form.matchType === 'regex' ? 'font-mono' : undefined
                    }
                  />
                  <FieldDescription>
                    {form.matchType === 'contains'
                      ? 'Le libellé de la banque ou le marchand. Majuscules, accents et ponctuation sont ignorés.'
                      : 'Expression régulière, sans distinction de majuscules.'}
                  </FieldDescription>
                  {errors.labelPattern && (
                    <FieldError>{errors.labelPattern}</FieldError>
                  )}
                </Field>

                <RuleMatches
                  conditions={
                    'conditions' in conditions ? conditions.conditions : null
                  }
                  categories={categories}
                />

                <MatchConditions
                  id={id}
                  form={form}
                  errors={errors}
                  change={change}
                  accountChoices={accountChoices}
                  summary={conditionsSummary || null}
                />
              </>
            )}

            {step === 'review' && (
              <>
                <div className="bg-muted/40 rounded-control space-y-1 py-1 overflow-hidden">
                  <StepLink label="Opérations" onClick={() => goTo('match')}>
                    <span className="font-medium">{sentence}</span>
                    {conditionsSummary && (
                      <span className="text-muted-foreground block text-xs">
                        {conditionsSummary}
                      </span>
                    )}
                  </StepLink>
                  <StepLink
                    label="Classer dans"
                    onClick={() => goTo('category')}
                  >
                    {category ? (
                      <span className="flex min-w-0 items-center gap-1.5">
                        <CategoryIcon
                          icon={category.icon}
                          color={category.color}
                          size="sm"
                        />
                        <span className="font-medium">{category.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        Catégorie inconnue
                      </span>
                    )}
                  </StepLink>
                </div>
                {category?.archivedAt && (
                  <p className="text-sm text-amber-700 dark:text-amber-400">
                    Cette catégorie est archivée : choisissez-en une autre ou
                    désactivez la règle.
                  </p>
                )}

                {preview.isPending && body !== null && (
                  <div className="space-y-2" aria-hidden="true">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                )}
                {preview.isError && (
                  <p role="alert" className="text-destructive text-sm">
                    {ruleErrorMessage(preview.error)}
                  </p>
                )}
                {preview.data && (
                  <RulePreview
                    preview={preview.data}
                    categories={categories}
                    rules={rules}
                    selfId={selfId}
                    onPreferOver={(winner) =>
                      change({
                        priority: Math.min(PRIORITY_MAX, winner.priority + 1),
                      })
                    }
                  />
                )}

                <OutcomeSettings
                  id={id}
                  form={form}
                  change={change}
                  filesTransfers={filesTransfers}
                  destinationChoices={destinationChoices}
                  summary={outcomeSummary || null}
                />

                {rule && (
                  <Button
                    type="button"
                    ghost
                    variant="danger"
                    className="w-full"
                    onClick={() => {
                      onOpenChange(false)
                      onDelete(rule)
                    }}
                  >
                    <Trash2Icon aria-hidden />
                    Supprimer la règle
                  </Button>
                )}
              </>
            )}

            {requestError && (
              <p role="alert" className="text-destructive text-sm">
                {requestError}
              </p>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
