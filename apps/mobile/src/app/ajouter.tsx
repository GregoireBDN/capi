import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Trash2 } from 'lucide-react-native'
import { useRef, useState } from 'react'
import type { PendingEntry } from '@capi/shared/offline-queue'
import { Keyboard, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { defaultDirection } from '@capi/shared/manual-entry'
import type { EntryKind } from '@capi/shared/manual-entry'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import { AddDock, LAST_STEP } from '#/add/AddDock'
import { AmountPage } from '#/add/AmountPage'
import { AmountTop } from '#/add/AmountTop'
import { DayPage } from '#/add/DayPage'
import { Detour } from '#/add/Detour'
import { draftOfPending, isStarted, newKey, shortcutsOf } from '#/add/draft'
import type { Shortcut } from '#/add/draft'
import { addingOf, cardFor } from '#/add/entry'
import { MyPart } from '#/add/MyPart'
import { OptionsPage } from '#/add/OptionsPage'
import { PeoplePicker } from '#/add/PeoplePicker'
import { contactsQuery, fileReceipt, suggestionsQuery } from '#/add/queries'
import type { Receipt } from '#/add/receipt'
import { add, announce, correct, NeedsNetworkError } from '#/add/save'
import type { Adding } from '#/add/save'
import { useDraft, useEntry } from '#/add/use-add'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { takeCorrected, useOffline } from '#/lib/offline/mode'
import { queue } from '#/lib/offline/phone'
import { ShareFields } from '#/operations/SharePage'
import { saveFailure } from '#/lib/session-fetch'
import { Button } from '#/ui/Button'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

/** Adds a new entry, or saves the correction of one that waits. */
const store = (
  adding: Adding,
  pending: PendingEntry | null,
  options: Parameters<typeof add>[1],
) => (pending ? correct(pending.id, adding) : add(adding, options))

const failureWords = (failure: unknown): string =>
  failure instanceof NeedsNetworkError ? failure.message : saveFailure(failure)

/**
 * What the panel was opened on (#1353): an entry that waits on the phone, to
 * be corrected or removed, and whether Capi is open without a network. Either
 * way only what can wait on the phone is offered (`own`).
 */
function useCorrected(today: string) {
  const offline = useOffline()
  const [pending] = useState(takeCorrected)
  return {
    offline,
    pending,
    from: pending ? draftOfPending(pending.fields, today) : undefined,
    own: offline || pending !== null,
    /** The last step's key. */
    done: pending ? 'Enregistrer' : undefined,
  }
}

/** « Supprimer »: the entry is never sent, or is deleted where it arrived. */
function RemoveKey({
  pending,
  onClose,
}: {
  pending: PendingEntry | null
  onClose: () => void
}) {
  if (!pending) return null
  return (
    <Button
      kind="danger"
      icon={Trash2}
      label="Supprimer"
      onPress={() =>
        ask({
          title: 'Supprimer cette opération ?',
          about: 'Elle ne sera pas envoyée à Capi.',
          action: 'Supprimer',
          run: () => void queue.remove(pending.id).finally(onClose),
        })
      }
    />
  )
}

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
  const { offline, pending, from, own, done } = useCorrected(today)
  const { draft, resumed, change, restart, forget } = useDraft(today, {
    from,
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
  const key = useRef(newKey())

  const { categories, accounts, entry, receipts } = useEntry(draft, own)
  const suggestions = useQuery(suggestionsQuery(draft.kind)).data
  const contacts =
    useQuery({ ...contactsQuery, enabled: entry.canShare }).data ?? []
  const { shortcuts, all } = shortcutsOf(categories, suggestions, draft.kind)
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

  /** Closes the panel without asking: what was typed is saved, or dropped. */
  function close() {
    forget()
    letGo()
    router.back()
  }

  async function save() {
    if (busy) return
    setBusy(true)
    setError(null)
    const adding = addingOf(draft, entry, key.current)
    try {
      const added = await store(adding, pending, {
        offline,
        hasReceipt: receipt !== null,
      })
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
      close()
      announce(adding, added)
      if (!filed) toast({ text: 'Ajouté, mais le reçu n’a pas pu être rangé' })
    } catch (failure) {
      haptic.refused()
      setError(failureWords(failure))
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
                own={own}
                payer={entry.payer?.name ?? null}
                resumed={resumed}
                onKind={pickKind}
                onRestart={restart}
              />
            }
            shortcuts={shortcuts}
            all={all}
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
            foot={<RemoveKey pending={pending} onClose={close} />}
          />
        </PanelPages>
        <AddDock
          step={step}
          ready={entry.ready.slice(0, step + 1).every(Boolean)}
          busy={busy}
          showAll={showAll}
          done={done}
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
              setDetour('mine')
            }}
          />
        </Detour>
      )}
      {detour === 'mine' && entry.payer && (
        <Detour title="Ma part" onBack={back} dock={validate}>
          <MyPart
            draft={draft}
            payer={entry.payer.name}
            billCents={entry.cents}
            mine={entry.myPart}
            onChange={change}
          />
        </Detour>
      )}
      {detour === 'share' && (
        <Detour title="Partager" onBack={back} dock={validate}>
          <ShareFields
            totalCents={entry.cents}
            draft={draft.share}
            contacts={contacts}
            onChange={(share) => change({ share })}
          />
        </Detour>
      )}
    </Sheet>
  )
}
