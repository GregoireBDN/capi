import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, ScrollView, View } from 'react-native'
import { PRIORITY_MAX } from '@capi/shared/rule-form'
import type { RuleDraft } from '@capi/shared/rule-form'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import {
  offerRule,
  suggestedRuleQuery,
  useRuleOffer,
} from '#/operations/rule-offer'
import type { RuleOffer } from '#/operations/rule-offer'
import { removeRule, ruleSaved } from '#/rules/actions'
import { Advanced } from '#/rules/Advanced'
import type { RuleSetting } from '#/rules/Advanced'
import { CategoryPage } from '#/rules/CategoryPage'
import { Operations } from '#/rules/Operations'
import { Overlap } from '#/rules/Overlap'
import { ruleFailure, rulesQuery } from '#/rules/queries'
import { RuleCard } from '#/rules/RuleCard'
import { SettingPage } from '#/rules/SettingPages'
import { useRuleEditor } from '#/rules/use-rule-editor'
import type { RuleEditor } from '#/rules/use-rule-editor'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

interface Lists {
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
}

/**
 * A rule created or edited (#1254), a half panel: the word, the category
 * it files into, the rule tried on the last 12 months as it is typed, the
 * rules it overlaps with, then « Avancé ». `?id=` edits that rule;
 * `?offer=1` starts from the correction just made (#1264); else a new one.
 * A choice (category, account…) is a page of the same panel.
 */
export default function RulePanel() {
  const { id, offer: offered } = useLocalSearchParams<{
    id?: string
    offer?: string
  }>()
  const rules = useQuery(rulesQuery)
  const categories = useQuery(categoriesQuery)
  const accounts = useQuery(accountsQuery)
  const live = useRuleOffer()
  // As it opens: saving drops the offer, and the panel closes by itself.
  const [offer] = useState(offered ? live : null)
  const failed = [rules, categories, accounts].find((query) => query.isError)
  if (failed)
    return (
      <Sheet>
        <LoadError
          error={failed.error}
          busy={failed.isFetching}
          onRetry={() => void failed.refetch()}
        />
      </Sheet>
    )
  if (!rules.data || !categories.data || !accounts.data)
    return <Sheet>{null}</Sheet>
  const lists = {
    rules: rules.data,
    categories: categories.data,
    accounts: accounts.data,
  }
  return (
    <Sheet>
      {offer ? (
        <Offered offer={offer} lists={lists} />
      ) : (
        <Editor
          rule={rules.data.find((rule) => rule.id === id) ?? null}
          lists={lists}
        />
      )}
    </Sheet>
  )
}

/** A new rule filled in with what the API proposes for a correction. */
function Offered({ offer, lists }: { offer: RuleOffer; lists: Lists }) {
  const suggestion = useQuery(suggestedRuleQuery(offer))
  if (!suggestion.data) return null
  return <Editor rule={null} draft={suggestion.data} lists={lists} />
}

type Detail = 'category' | RuleSetting

function Editor({
  rule,
  draft,
  lists,
}: {
  rule: CategorizationRuleDto | null
  draft?: RuleDraft
  lists: Lists
}) {
  const theme = useTheme()
  const editor = useRuleEditor({ rule, draft, categories: lists.categories })
  const [detail, setDetail] = useState<Detail>('category')
  const [step, setStep] = useState(0)
  const [sending, setSending] = useState<'save' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const letGo = useUnsaved(editor.changed && sending === null)
  const open = (page: Detail) => {
    setError(null)
    setDetail(page)
    setStep(1)
  }
  const back = () => setStep(0)

  /** The panel closes at once; the toast then says what the rules moved. */
  async function send(
    kind: 'save' | 'remove',
    run: () => Promise<() => Promise<void>>,
  ) {
    if (sending) return
    setSending(kind)
    setError(null)
    try {
      const after = await run()
      haptic.done()
      if (draft) offerRule(null)
      letGo()
      router.back()
      after().catch((failure: unknown) => toastFailed(ruleFailure(failure)))
    } catch (failure) {
      haptic.refused()
      setError(ruleFailure(failure))
      setSending(null)
    }
  }

  function save() {
    const errors = editor.check()
    if (errors) {
      haptic.refused()
      if (errors.amount) open('amount')
      return
    }
    void send('save', async () => {
      const saved = await editor.save()
      return () => ruleSaved(saved, rule)
    })
  }

  function remove(existing: CategorizationRuleDto) {
    const run = () =>
      void send('remove', () => Promise.resolve(() => removeRule(existing)))
    // A browser has no such question: that build is for screenshots only.
    if (Platform.OS === 'web') return run()
    haptic.key()
    Alert.alert(
      'Supprimer la règle ?',
      'Ses opérations repassent par les autres règles, ou retournent dans « À revoir ».',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: run },
      ],
    )
  }

  return (
    <>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        {[
          <ScrollView
            key="rule"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ROOM}
          >
            <T size={22} weight={600} accessibilityRole="header">
              {rule ? 'Règle' : 'Nouvelle règle'}
            </T>
            <RuleCard editor={editor} onCategory={() => open('category')} />
            <Operations editor={editor} categories={lists.categories} />
            <Overlaps editor={editor} lists={lists} />
            <Advanced editor={editor} accounts={lists.accounts} onOpen={open} />
          </ScrollView>,
          // Only while it shows: a field in a page out of sight pulls the pager.
          step === 0 ? (
            <View key="none" />
          ) : detail === 'category' ? (
            <CategoryPage
              key="category"
              categories={lists.categories}
              value={editor.form.categoryId}
              onBack={back}
              onPick={(categoryId) => editor.change({ categoryId })}
            />
          ) : (
            <SettingPage
              key={detail}
              setting={detail}
              editor={editor}
              accounts={lists.accounts}
              onBack={back}
            />
          ),
        ]}
      </PanelPages>
      {step === 0 && (
        <SaveDock
          label={rule ? 'Enregistrer' : 'Créer la règle'}
          onSave={save}
          onDelete={rule ? () => remove(rule) : undefined}
          busy={sending === 'save'}
          disabled={sending !== null || !editor.complete}
          above={
            error && (
              <T
                size={15}
                color={theme.destructive}
                accessibilityRole="alert"
                style={{ textAlign: 'center' }}
              >
                {error}
              </T>
            )
          }
        />
      )}
    </>
  )
}

/**
 * « Se recouvrent »: the rules that catch the same operations. Where
 * another wins, « Faire gagner » raises the draft's priority, saved with it.
 */
function Overlaps({ editor, lists }: { editor: RuleEditor; lists: Lists }) {
  const theme = useTheme()
  const { form, selfId, preview, change } = editor
  const self = {
    labelPattern: form.labelPattern.trim(),
    categoryId: form.categoryId,
  }
  const overlaps = (preview?.conflicts ?? []).flatMap((conflict) => {
    const wins = conflict.winnerRuleId === selfId
    const other = lists.rules.find(
      (rule) =>
        rule.id === (wins ? conflict.loserRuleId : conflict.winnerRuleId),
    )
    return other ? [{ other, wins, count: conflict.count }] : []
  })
  if (overlaps.length === 0) return null
  return (
    <View style={{ gap: 10 }}>
      <T size={16} weight={600} color={theme.muted} accessibilityRole="header">
        Se recouvrent
      </T>
      {overlaps.map(({ other, wins, count }) => (
        <Overlap
          key={other.id}
          winner={wins ? self : other}
          loser={wins ? other : self}
          count={count}
          categories={lists.categories}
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
    </View>
  )
}
