import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { createAdditionKey } from '@capi/shared/addition-key'
import { currentDay } from '@capi/shared/calendar'
import { entryKinds } from '@capi/shared/category-sections'
import { byAfter } from '@capi/shared/category-sharing'
import { defaultDirection } from '@capi/shared/manual-entry'
import type { EntryKind } from '@capi/shared/manual-entry'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import { AddDock, LAST_STEP } from '#/add/AddDock'
import { AmountPage } from '#/add/AmountPage'
import { AmountTop } from '#/add/AmountTop'
import { DayPage } from '#/add/DayPage'
import { Detour } from '#/add/Detour'
import {
  isMoneyIn,
  isRefundDraft,
  isStarted,
  newKey,
  shortcutsOf,
} from '#/add/draft'
import type { Shortcut } from '#/add/draft'
import { addingOf, cardFor } from '#/add/entry'
import { MyPart } from '#/add/MyPart'
import { OptionsPage } from '#/add/OptionsPage'
import { PeoplePicker } from '#/add/PeoplePicker'
import { contactsQuery, fileReceipt, suggestionsQuery } from '#/add/queries'
import type { Receipt } from '#/add/receipt'
import { add, announce } from '#/add/save'
import { useDraft, useEntry } from '#/add/use-add'
import { haptic } from '#/lib/haptics'
import { ShareFields } from '#/operations/SharePage'
import { saveFailure } from '#/lib/session-fetch'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toastFailed } from '#/ui/Toast'

/** A screen opened over the steps, in the same panel. */
type Detoured = 'payer' | 'mine' | 'share' | null

/**
 * Adding an expense, an income or a transfer in the web app's three steps,
 * each a page a finger can slide: the amount and its category, the day and
 * the account, the rest.
 */
export default function Add() {
  const params = useLocalSearchParams<{
    categoryId?: string
    /** « Quelqu’un a payé pour moi », from a person's page: who. */
    payerId?: string
    payerName?: string
    /** The same from the list: `other` opens on « Qui a payé ? ». */
    paidBy?: string
    /** From an account's page: paid with it, as an expense or a credit. */
    accountId?: string
    kind?: string
  }>()
  const today = currentDay()
  const { draft, resumed, change, restart, forget } = useDraft(today, {
    categoryId: params.categoryId,
    payer:
      params.payerId && params.payerName
        ? { contactId: params.payerId, name: params.payerName }
        : undefined,
    accountId: params.accountId,
    kind: TRANSACTION_KINDS.find((kind) => kind === params.kind),
  })
  const [step, setStep] = useState(0)
  const [detour, setDetour] = useState<Detoured>(
    params.paidBy === 'other' ? 'payer' : null,
  )
  const [showAll, setShowAll] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const input = useRef<TextInputInstance>(null)
  const [key] = useState(() => createAdditionKey(newKey))

  const { categories, accounts, entry, receipts } = useEntry(draft)
  const suggestions = useQuery(
    // Money in keeps the labels of an income, refund or not (#1834).
    suggestionsQuery(entryKinds(draft.kind, isMoneyIn(draft))[0]),
  ).data
  const contacts =
    useQuery({ ...contactsQuery, enabled: entry.canShare }).data ?? []
  const shortcuts = shortcutsOf(categories, suggestions, draft)
  const letGo = useUnsaved(isStarted(draft) || receipt !== null)

  /** The page a finger slid to, or the one a key asked for. */
  function arrive(next: number) {
    if (next === step) return
    setStep(next)
    haptic.open()
    if (next === 0) input.current?.focus()
    else Keyboard.dismiss()
  }
  function open(next: Detoured) {
    Keyboard.dismiss()
    setDetour(next)
  }
  function pickKind(kind: EntryKind) {
    setTried(false)
    change({
      kind,
      direction: defaultDirection(kind),
      categoryId: null,
      picked: false,
      label: '',
      accountId: null,
      payer: null,
    })
    input.current?.focus()
  }
  function pick(shortcut: Shortcut | null) {
    haptic.choice()
    if (shortcut) {
      const { label, category } = shortcut
      const typedByHand = !suggestions?.items.some(
        (usual) => usual.label === draft.label,
      )
      const card = cardFor(category, accounts)
      change({
        // Money in: its category says an income or a refund (#1834).
        kind: category.kind,
        categoryId: category.id,
        picked: true,
        label: label ?? (typedByHand ? draft.label : ''),
        ...(card ? { accountId: card.id } : {}),
      })
    } else change({ categoryId: null, picked: true })
    if (entry.cents > 0) arrive(1)
    else input.current?.focus()
  }

  function advance() {
    if (!entry.ready[step]) {
      haptic.refused()
      return setTried(true)
    }
    if (step < LAST_STEP) return arrive(step + 1)
    const lacking = entry.ready.indexOf(false)
    if (lacking === -1) return void save()
    haptic.refused()
    setTried(true)
    arrive(lacking)
  }

  async function save() {
    if (busy) return
    setBusy(true)
    setError(null)
    const adding = addingOf(draft, entry, key.of(draft))
    try {
      const added = await add(adding)
      const filed =
        !receipt || !added.saved
          ? true
          : await fileReceipt(
              receipt,
              draft.label.trim() || (entry.category?.name ?? ''),
              added.saved.id,
            ).then(
              () => true,
              () => false,
            )
      haptic.done()
      forget()
      letGo()
      router.back()
      announce(adding, added)
      if (!filed) toastFailed('Ajouté, mais pas son reçu')
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  const back = () => setDetour(null)
  const validate = <SaveDock label="Valider" onSave={back} />
  return (
    <Sheet>
      <View style={{ flex: 1, display: detour ? 'none' : 'flex' }}>
        <PanelPages step={step} onStep={arrive} locked={!entry.ready[0]}>
          <AmountPage
            draft={draft}
            entry={entry}
            input={input}
            top={
              <AmountTop
                kind={params.categoryId ? null : draft.kind}
                refund={isRefundDraft(draft)}
                payer={entry.payer?.name ?? null}
                resumed={resumed}
                onKind={pickKind}
                onRestart={restart}
              />
            }
            shortcuts={shortcuts}
            categories={categories}
            showAll={showAll}
            tried={tried}
            onChange={change}
            onPick={pick}
            onFocus={() => setShowAll(false)}
          />
          <DayPage
            draft={draft}
            entry={entry}
            today={today}
            tried={tried}
            onChange={change}
            onPayer={() => open('payer')}
          />
          <OptionsPage
            draft={draft}
            entry={entry}
            receipt={receipts ? receipt : null}
            receipts={receipts}
            tried={tried}
            error={error}
            onChange={change}
            onReceipt={setReceipt}
            onShare={() => open(entry.payer ? 'mine' : 'share')}
          />
        </PanelPages>
        <AddDock
          step={step}
          ready={entry.ready.slice(0, step + 1).every(Boolean)}
          busy={busy}
          showAll={showAll}
          moneyIn={isMoneyIn(draft)}
          onStep={arrive}
          onNext={advance}
          onToggleAll={() => {
            haptic.key()
            if (showAll) return input.current?.focus()
            Keyboard.dismiss()
            setShowAll(true)
          }}
        />
      </View>
      {detour === 'payer' && (
        <Detour title="Qui a payé ?" onBack={back}>
          <PeoplePicker
            label="Qui a payé ?"
            contacts={contacts}
            chosen={entry.payer ? [entry.payer] : []}
            onPick={(payer) => {
              change({ payer })
              // Of what bill? Its amount comes first, then « Ma part ».
              if (entry.cents > 0) return setDetour('mine')
              back()
              input.current?.focus()
            }}
          />
        </Detour>
      )}
      {detour === 'mine' && entry.payer && (
        <MyPart
          draft={draft}
          payer={entry.payer.name}
          billCents={entry.cents}
          mine={entry.myPart}
          dock={validate}
          onChange={change}
          onBack={back}
        />
      )}
      {detour === 'share' && (
        <Detour
          title={entry.split.usual ? 'Partager autrement' : 'Partager'}
          onBack={back}
          dock={validate}
        >
          <ShareFields
            totalCents={entry.cents}
            draft={entry.split.share}
            contacts={contacts}
            onChange={(share) =>
              change({
                share,
                justForMe: byAfter(share, entry.split.usual) === 'mine',
              })
            }
          />
        </Detour>
      )}
    </Sheet>
  )
}
