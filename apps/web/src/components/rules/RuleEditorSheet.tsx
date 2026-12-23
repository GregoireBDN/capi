import {
  Button,
  Sheet,
  SheetBar,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, Trash2Icon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { CategoryPicker } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import {
  EDITOR_STEADY_HEIGHT,
  editorSide,
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'
import {
  PRIORITY_MAX,
  RuleAdvanced,
  RuleSettingScreen,
  SETTING_TITLES,
} from './RuleAdvanced'
import type { RuleSetting } from './RuleAdvanced'
import { RuleFlow } from './RuleFlow'
import { RuleOperations } from './RuleOperations'
import { RuleOverlap } from './RuleOverlap'
import type { RuleDraft } from './rule-form'
import { useRuleEditor } from './use-rule-editor'
import type { RuleEditor } from './use-rule-editor'

export { bodyFromForm, formFromRule, type RuleForm } from './rule-form'

/** The rule itself, or the screen of what is being chosen. */
type Screen = 'rule' | 'category' | RuleSetting

interface RuleEditorProps {
  /** The rule to edit, or null for a new one. */
  rule: CategorizationRuleDto | null
  /** What a new rule is filled in with, after a correction (#1264). */
  draft?: RuleDraft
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
  onDelete?: (rule: CategorizationRuleDto) => void
}

/**
 * Creates or edits a rule on one screen (#1254, the owner's choice): the
 * word, an arrow, its category; then what it catches and changes, the rules
 * it overlaps with, « Avancé » as rows; « Enregistrer » at the bottom with
 * the bin beside it. A choice (category, account…) opens its own screen
 * with ‹. From the bottom on phones, a modal otherwise.
 */
export function RuleEditorSheet({
  open,
  onOpenChange,
  loading = false,
  ...props
}: RuleEditorProps & {
  open: boolean
  /** The draft is on its way: the panel at its height, its form after. */
  loading?: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const titleRef = useRef<HTMLHeadingElement>(null)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={cn(
          'flex flex-col gap-0 overflow-hidden',
          EDITOR_STEADY_HEIGHT,
        )}
        onOpenAutoFocus={(event) => {
          // The title, never a field: no keyboard on phones.
          event.preventDefault()
          titleRef.current?.focus({ preventScroll: true })
        }}
      >
        {/* Mounted with the panel: a fresh form on every opening. */}
        {loading ? (
          <RuleEditorSkeleton titleRef={titleRef} />
        ) : (
          <RuleEditorForm
            {...props}
            titleRef={titleRef}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function RuleEditorSkeleton({
  titleRef,
}: {
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  return (
    <div className={FORM_SHEET_FORM} aria-busy="true">
      <SheetBar titleRef={titleRef} title="Nouvelle règle" />
      <FormSheetBody className="space-y-5">
        <Skeleton aria-hidden className="h-36 w-full" />
        <Skeleton aria-hidden className="h-32 w-full" />
      </FormSheetBody>
    </div>
  )
}

function RuleEditorForm({
  rule,
  draft,
  rules,
  categories,
  accounts,
  onSaved,
  onDelete,
  onClose,
  titleRef,
}: RuleEditorProps & {
  onClose: () => void
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  const [screen, setScreen] = useState<Screen>('rule')
  const editor = useRuleEditor({
    rule,
    draft,
    categories,
    onSaved: (saved) => {
      onClose()
      onSaved(saved, rule)
    },
  })

  function goTo(target: Screen) {
    setScreen(target)
    // The screen's title, read out by screen readers.
    requestAnimationFrame(() =>
      titleRef.current?.focus({ preventScroll: true }),
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const errors = editor.check()
    if (screen !== 'rule') {
      if (screen !== 'amount' || !errors?.amount) goTo('rule')
      return
    }
    if (!errors) editor.save()
    else if (errors.amount) goTo('amount')
  }

  if (screen === 'category') {
    return (
      <div className={FORM_SHEET_FORM}>
        <SheetBar
          titleRef={titleRef}
          title="Classer dans"
          onBack={() => goTo('rule')}
        />
        <CategoryPicker
          categories={categories}
          value={editor.form.categoryId || null}
          onPick={(categoryId) => {
            editor.change({ categoryId })
            goTo('rule')
          }}
        />
      </div>
    )
  }
  if (screen !== 'rule') {
    return (
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <SheetBar
          titleRef={titleRef}
          title={SETTING_TITLES[screen]}
          onBack={() => goTo('rule')}
        />
        <FormSheetBody>
          <RuleSettingScreen
            setting={screen}
            editor={editor}
            accounts={accounts}
            onDone={() => goTo('rule')}
          />
        </FormSheetBody>
        {(screen === 'merchant' ||
          screen === 'amount' ||
          screen === 'priority') && (
          <div className="flex shrink-0 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] group-data-keyboard-open/sheet:pb-2">
            <Button
              type="submit"
              className="h-[52px] flex-1 rounded-full text-[17px] font-semibold [&_svg]:size-[20px]"
            >
              <CheckIcon aria-hidden strokeWidth={2.6} />
              OK
            </Button>
          </div>
        )}
      </form>
    )
  }
  return (
    <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
      <SheetBar titleRef={titleRef} title={rule ? 'Règle' : 'Nouvelle règle'} />
      <FormSheetBody className="space-y-5 in-data-keyboard-open:pb-4!">
        <RuleFlow editor={editor} onPickCategory={() => goTo('category')} />
        <RuleOperations editor={editor} categories={categories} />
        <Overlaps editor={editor} rules={rules} categories={categories} />
        <RuleAdvanced editor={editor} accounts={accounts} onOpen={goTo} />
      </FormSheetBody>
      {editor.saveError && (
        <p role="alert" className="text-destructive shrink-0 px-4 pt-2 text-sm">
          {editor.saveError}
        </p>
      )}
      <FormSheetSave
        disabled={!editor.complete}
        loading={editor.saving}
        second={
          rule && onDelete
            ? {
                icon: Trash2Icon,
                label: 'Supprimer',
                name: 'Supprimer la règle',
                variant: 'danger',
                onClick: () => {
                  onClose()
                  onDelete(rule)
                },
              }
            : undefined
        }
      />
    </form>
  )
}

/**
 * « Se recouvrent »: the rules that catch the same transactions. Where
 * another wins, « Faire gagner » raises the draft's priority, saved with it.
 */
function Overlaps({
  editor,
  rules,
  categories,
}: {
  editor: RuleEditor
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
}) {
  const { form, selfId, preview, change } = editor
  const draft = {
    labelPattern: form.labelPattern.trim(),
    categoryId: form.categoryId,
  }
  const overlaps = (preview?.conflicts ?? []).flatMap((conflict) => {
    const wins = conflict.winnerRuleId === selfId
    const other = rules.find(
      (r) => r.id === (wins ? conflict.loserRuleId : conflict.winnerRuleId),
    )
    return other ? [{ other, wins, count: conflict.count }] : []
  })
  if (overlaps.length === 0) return null
  return (
    <section aria-labelledby="rule-overlaps">
      <SectionTitle level={3} id="rule-overlaps" title="Se recouvrent" />
      <ul className="space-y-2">
        {overlaps.map(({ other, wins, count }) => (
          <RuleOverlap
            key={other.id}
            winner={wins ? draft : other}
            loser={wins ? other : draft}
            count={count}
            categories={categories}
            onPrefer={
              wins
                ? undefined
                : () =>
                    change({
                      priority: Math.min(PRIORITY_MAX, other.priority + 1),
                    })
            }
          />
        ))}
      </ul>
    </section>
  )
}
