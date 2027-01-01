import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { directionAfterKind } from '@capi/shared/manual-entry'
import { withShare } from '@capi/shared/edit-sharing'
import { editBody, editDraftOf, undoBody } from '@capi/shared/transaction-draft'
import type { EditDraft } from '@capi/shared/transaction-draft'
import { fieldsOf, signedCents } from '@capi/shared/transaction-edit'
import type { EditFields } from '@capi/shared/transaction-edit'
import { draftSplitError } from '@capi/shared/transaction-split'
import type {
  AccountDto,
  CategoryDto,
  SaveTransactionEditDto,
  TransactionDto,
} from '#/api/types.gen'
import { FillRows } from '#/cars/FillRows'
import { haptic } from '#/lib/haptics'
import {
  accountsQuery,
  categoriesQuery,
  removeExpense,
  useModules,
} from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import {
  AccountPage,
  CategoryPage,
  DayPage,
  MainPage,
} from '#/operations/EditPages'
import type { Detail } from '#/operations/EditPages'
import {
  EnvelopePage,
  FollowPage,
  MoreRows,
  ReceiptPage,
} from '#/operations/MorePages'
import { CounterpartPage, OptionRows } from '#/operations/OptionPages'
import { SharePage } from '#/operations/SharePage'
import { PartCategoryPage, SplitPage } from '#/operations/SplitPage'
import { useMergeInSheet } from '#/merge/use-merge-in-sheet'
import { badShares, useSharing } from '#/operations/use-sharing'
import { offerRule } from '#/operations/rule-offer'
import {
  contactsQuery,
  envelopesQuery,
  loadedOperation,
  operationQuery,
  saveOperation,
} from '#/operations/queries'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { RepaymentPage } from '#/settle/RepaymentPage'
import { RepaymentRows } from '#/settle/RepaymentRows'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast, toastFailed } from '#/ui/Toast'

/** The accounts an entry by hand can sit on: a bank's, a card typed by hand. */
const WITH_ENTRIES = ['checking', 'savings', 'meal_voucher', 'gift_card']
const entryAccounts = (every: readonly AccountDto[], own: string) =>
  every.filter(
    ({ type, archivedAt, id }) =>
      WITH_ENTRIES.includes(type) && (!archivedAt || id === own),
  )

/** The editor's two halves: the fields, and what its option pages change. */
interface Edit {
  fields: EditFields
  draft: EditDraft
}

/** What keeps the draft from being saved, or null. */
function refusal(
  item: TransactionDto,
  { fields, draft }: Edit,
  categories: readonly CategoryDto[],
): string | null {
  const cents = signedCents(fields)
  if (item.manual && !cents) return 'Le montant manque'
  const total = cents ?? item.amountCents
  const split = draftSplitError(draft.splits, total, categories)
  if (split) return split
  if (badShares(draft, total))
    return 'Les parts doivent laisser quelque chose à chacun'
  return null
}

/**
 * One operation, a half panel (#398): opened by its row, or on its
 * categories by « Classer », where a tap files it at once (#322).
 */
export default function Operation() {
  const { id, on } = useLocalSearchParams<{ id: string; on?: string }>()
  const [loaded] = useState(() => loadedOperation(id))
  const read = useQuery({ ...operationQuery(id), enabled: !loaded })
  const item = loaded ?? read.data
  if (item) return <Mergeable item={item} filing={on === 'category'} />
  return (
    <Sheet>
      {read.isError ? (
        <LoadError
          error={read.error}
          busy={read.isFetching}
          onRetry={() => void read.refetch()}
        />
      ) : (
        read.data === null && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Opération introuvable" />
          </View>
        )
      )}
    </Sheet>
  )
}

const confirmRemove = (run: () => void) =>
  ask({ question: QUESTIONS.operation(), run })

/** Leaves the panel for the receipt's page: never a page over a panel. */
function viewReceipt(id: string | null, letGo: () => void) {
  if (!id) return
  haptic.open()
  letGo()
  router.back()
  router.push(`/documents/${id}`)
}

/** The editor, or the merge of a planned operation in its place (#1904). */
function Mergeable(props: { item: TransactionDto; filing: boolean }) {
  const { mergeKey, mergePages } = useMergeInSheet({
    item: props.item,
    onDone: () => router.back(),
  })
  if (mergePages) return <Sheet>{mergePages}</Sheet>
  return <Editor {...props} mergeKey={mergeKey} />
}

interface EditorProps {
  item: TransactionDto
  filing: boolean
  mergeKey: (changed: boolean) => ReactNode
}

function Editor({ item, filing, mergeKey }: EditorProps) {
  const was = useMemo(() => fieldsOf(item), [item])
  const initial = useMemo(() => editDraftOf(item), [item])
  const [fields, setFields] = useState(was)
  /** The sign chosen with the amount: a kind never changes it for good. */
  const [side, setSide] = useState(was.direction)
  const [draft, setDraft] = useState(initial)
  const [detached, setDetached] = useState(false)
  const [detail, setDetail] = useState<Detail>('category')
  /** The part of the split whose category is being chosen. */
  const [part, setPart] = useState(0)
  const [step, setStep] = useState(filing ? 1 : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isOn = useModules()
  const categories = useQuery(categoriesQuery).data ?? []
  const every = useQuery(accountsQuery).data ?? []
  const accounts = entryAccounts(every, was.accountId)
  const contacts = useQuery({
    ...contactsQuery,
    enabled: isOn('shared-expenses') && detail === 'share',
  })

  const envelopes =
    useQuery({ ...envelopesQuery, enabled: isOn('envelopes') }).data ?? []

  function change(next: Partial<EditFields>) {
    if (next.direction) setSide(next.direction)
    setFields((current) => ({
      ...current,
      // A bank row keeps the bank's sign.
      ...(item.manual &&
        next.kind && {
          direction: directionAfterKind(next.kind, {
            own: side,
            current: current.direction,
          }),
        }),
      ...next,
    }))
  }

  const bodyOf = (now: Edit): SaveTransactionEditDto => ({
    ...editBody({ item, was, initial, ...now }),
    ...(detached && { detachReceipt: true }),
  })
  const body = bodyOf({ fields, draft })
  const changed = Object.keys(body).length > 0
  const refused = refusal(item, { fields, draft }, categories)
  const letGo = useUnsaved(changed && !busy)
  const { now, sharing } = useSharing(item, { fields, draft })

  function open(next: Detail) {
    Keyboard.dismiss()
    setDetail(next)
    setStep(1)
  }

  async function save(sent: SaveTransactionEditDto) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await saveOperation(item.id, sent)
      haptic.done()
      letGo()
      router.back()
      // A category corrected can become a rule (#1264).
      const filed = sent.changes?.categoryId ?? sent.manual?.categoryId
      const category = categories.find(({ id }) => id === filed)
      if (category) offerRule({ transaction: saved, category })
      // « Annuler » puts it back as it was, where there is a way back.
      const undo = sent.detachReceipt ? null : undoBody(item, sent, saved)
      toast({
        text: 'Opération enregistrée',
        ...(undo && {
          action: {
            label: 'Annuler',
            run: () => {
              haptic.key()
              offerRule(null)
              saveOperation(item.id, undo).catch((failure: unknown) =>
                toastFailed(saveFailure(failure)),
              )
            },
          },
        }),
      })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
      setStep(0)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await removeExpense(item.id)
      haptic.done()
      letGo()
      router.back()
      toast({ text: 'Opération supprimée' })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  const askRemove = () => confirmRemove(() => void remove())

  const back = () => setStep(0)
  const pages = {
    category: (
      <CategoryPage
        fields={fields}
        moneyIn={side === 'in'}
        categories={categories}
        onBack={back}
        onPicked={(picked) => {
          change(picked)
          // « Classer »: a tap on a category files it at once.
          if (filing && picked.categoryId)
            return void save(
              bodyOf({ fields: { ...fields, ...picked }, draft }),
            )
          back()
        }}
      />
    ),
    day: (
      <DayPage
        fields={fields}
        today={currentDay()}
        onChange={change}
        onBack={back}
      />
    ),
    counterpart: (
      <CounterpartPage
        item={now}
        value={draft.counterpartAccountId}
        accounts={every}
        onBack={back}
        onPick={(counterpartAccountId) => {
          setDraft({ ...draft, counterpartAccountId })
          back()
        }}
      />
    ),
    share: (
      <SharePage
        item={now}
        totalCents={Math.abs(now.amountCents)}
        sharing={sharing}
        contacts={contacts.data ?? []}
        onChange={(share) =>
          setDraft(withShare(draft, share, { ...sharing, saved: item }))
        }
        onBack={back}
      />
    ),
    split: (
      <SplitPage
        item={now}
        parts={draft.splits}
        categories={categories}
        onChange={(splits) => setDraft({ ...draft, splits })}
        onBack={back}
        onCategory={(index) => {
          Keyboard.dismiss()
          setPart(index)
          setStep(2)
        }}
      />
    ),
    prepaid: (
      <FollowPage item={now} draft={draft} onChange={setDraft} onBack={back} />
    ),
    envelope: (
      <EnvelopePage
        item={now}
        value={draft.envelope}
        envelopes={envelopes}
        onChange={(envelope) => setDraft({ ...draft, envelope })}
        onBack={back}
      />
    ),
    receipt: (
      <ReceiptPage
        detached={detached}
        onChange={setDetached}
        onView={() => viewReceipt(item.receiptId, letGo)}
        onBack={back}
      />
    ),
    repayment: (
      <RepaymentPage
        item={item}
        draft={draft.repayment}
        onChange={(repayment) => setDraft({ ...draft, repayment })}
        onBack={back}
      />
    ),
    account: (
      <AccountPage
        fields={fields}
        accounts={accounts}
        onBack={back}
        onPicked={(picked) => {
          change(picked)
          back()
        }}
      />
    ),
  }

  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <MainPage
          item={item}
          fields={fields}
          categories={categories}
          accounts={accounts}
          error={error}
          mergeKey={mergeKey(changed)}
          options={
            <OptionRows
              item={now}
              draft={draft}
              categories={categories}
              accounts={every}
              sharing={isOn('shared-expenses') ? sharing : null}
              onMine={(mine) =>
                setDraft({ ...draft, sharedBy: mine ? 'mine' : 'category' })
              }
              more={
                <>
                  {isOn('shared-expenses') && (
                    <RepaymentRows
                      item={now}
                      saved={item}
                      draft={draft}
                      onOpen={() => open('repayment')}
                      onPerson={(contactId) => {
                        router.back()
                        router.push(`/owed/${contactId}`)
                      }}
                    />
                  )}
                  <MoreRows
                    item={now}
                    draft={draft}
                    envelopes={envelopes}
                    following={isOn('subscriptions')}
                    detached={detached}
                    onOpen={open}
                  />
                  {isOn('fuel') && <FillRows item={item} />}
                </>
              }
              onOpen={open}
            />
          }
          onChange={change}
          onOpen={open}
        />
        {pages[detail]}
        <PartCategoryPage
          value={draft.splits[part]?.categoryId ?? ''}
          moneyIn={item.amountCents > 0}
          categories={categories}
          onBack={() => setStep(1)}
          onPick={(categoryId) => {
            setDraft({
              ...draft,
              splits: draft.splits.map((own, at) =>
                at === part ? { ...own, categoryId } : own,
              ),
            })
            setStep(1)
          }}
        />
      </PanelPages>
      {step === 0 && (
        <SaveDock
          busy={busy}
          disabled={!changed || refused !== null}
          onSave={() => void save(body)}
          onDelete={item.manual ? askRemove : undefined}
        />
      )}
    </Sheet>
  )
}
