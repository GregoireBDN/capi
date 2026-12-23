import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { Keyboard } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { AddDock, LAST_STEP } from '#/add/AddDock'
import { AmountPage } from '#/add/AmountPage'
import { DayPage } from '#/add/DayPage'
import { newKey, payingAccounts, shortcutsOf } from '#/add/draft'
import type { Draft, Shortcut } from '#/add/draft'
import { OptionsPage } from '#/add/OptionsPage'
import { currentDay } from '@capi/shared/calendar'
import { haptic } from '#/lib/haptics'
import { typedCents } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import {
  accountsQuery,
  addExpense,
  categoriesQuery,
  removeExpense,
  suggestionsQuery,
} from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

const announce = (id: string, text: string) =>
  toast({
    text,
    action: {
      label: 'Annuler',
      run: () => {
        haptic.key()
        removeExpense(id).catch(() => {
          haptic.refused()
          toast({ text: 'Impossible d’annuler' })
        })
      },
    },
  })

/**
 * Adding an expense in the web app's three steps, each a page a finger can
 * slide: the amount and its category, the day and the account, the rest.
 */
export default function Add() {
  const params = useLocalSearchParams<{ categoryId?: string }>()
  const today = currentDay()
  const [draft, setDraft] = useState<Draft>({
    amount: '',
    categoryId: params.categoryId ?? null,
    date: today,
    accountId: null,
    label: '',
    isOneOff: false,
    note: '',
  })
  const change = (next: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...next }))
  const [step, setStep] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<TextInputInstance>(null)
  const key = useRef(newKey())

  const categories = useQuery(categoriesQuery).data ?? []
  const suggestions = useQuery(suggestionsQuery).data
  const { shortcuts, all } = shortcutsOf(categories, suggestions)
  const category = categories.find(({ id }) => id === draft.categoryId)
  const accounts = payingAccounts(useQuery(accountsQuery).data ?? [], category)
  // The one tapped, while the category allows it; else the current account.
  const account =
    accounts.find(({ id }) => id === draft.accountId) ??
    accounts.find(({ type }) => type === 'checking') ??
    accounts.at(0)
  const cents = typedCents(draft.amount) ?? 0
  const ready = cents > 0 && draft.categoryId !== null
  const letGo = useUnsaved(
    cents > 0 || draft.label.trim() !== '' || draft.note.trim() !== '',
  )

  /** The page a finger slid to, or the one a key asked for. */
  function arrive(next: number) {
    if (next === step) return
    setStep(next)
    haptic.open()
    if (next === 0) input.current?.focus()
    else Keyboard.dismiss()
  }
  function pick({ label, category: picked }: Shortcut) {
    haptic.choice()
    const typedByHand = !suggestions?.items.some((s) => s.label === draft.label)
    change({
      categoryId: picked.id,
      label: label ?? (typedByHand ? draft.label : ''),
    })
    if (cents > 0) arrive(1)
    else input.current?.focus()
  }

  function advance() {
    if (!ready) {
      haptic.refused()
      setTried(true)
      return arrive(0)
    }
    if (step < LAST_STEP) return arrive(step + 1)
    void save()
  }

  async function save() {
    if (!account || !draft.categoryId || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await addExpense({
        amountCents: cents,
        kind: 'expense',
        direction: 'out',
        categoryId: draft.categoryId,
        bookingDate: draft.date,
        label: draft.label.trim() || null,
        accountId: account.id,
        isOneOff: draft.isOneOff,
        note: draft.note.trim() || null,
        key: key.current,
      })
      haptic.done()
      letGo()
      router.back()
      announce(
        saved.id,
        [formatCents(saved.amountCents), saved.category?.name]
          .filter(Boolean)
          .join(' · '),
      )
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  const shown = { ...draft, accountId: account?.id ?? null }
  return (
    <Sheet>
      <PanelPages step={step} onStep={arrive} locked={!ready}>
        <AmountPage
          draft={draft}
          input={input}
          shortcuts={shortcuts}
          all={all}
          showAll={showAll}
          tried={tried}
          onAmount={(amount) => change({ amount })}
          onPick={pick}
          onFocus={() => setShowAll(false)}
        />
        <DayPage
          draft={shown}
          category={category}
          accounts={accounts}
          today={today}
          onChange={change}
        />
        <OptionsPage
          draft={shown}
          category={category}
          error={error}
          onChange={change}
        />
      </PanelPages>
      <AddDock
        step={step}
        ready={ready}
        busy={busy}
        showAll={showAll}
        onStep={arrive}
        onNext={advance}
        onToggleAll={() => {
          haptic.key()
          if (showAll) return input.current?.focus()
          Keyboard.dismiss()
          setShowAll(true)
        }}
      />
    </Sheet>
  )
}
