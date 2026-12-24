import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Alert, Keyboard, Platform, View } from 'react-native'
import { parseEurosToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { fieldChanges, fieldsOf } from '@capi/shared/transaction-edit'
import type { EditFields } from '@capi/shared/transaction-edit'
import type { SaveTransactionEditDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery, removeExpense } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import {
  AccountPage,
  CategoryPage,
  DayPage,
  MainPage,
} from '#/operations/EditPages'
import type { Detail } from '#/operations/EditPages'
import {
  loadedOperation,
  operationQuery,
  saveOperation,
} from '#/operations/queries'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

/** The accounts an entry by hand can sit on: a bank's, a card typed by hand. */
const WITH_ENTRIES = ['checking', 'savings', 'meal_voucher', 'gift_card']

/** What « Enregistrer » sends: only what changed (#435). */
function bodyOf(
  item: TransactionDto,
  was: EditFields,
  fields: EditFields,
): SaveTransactionEditDto {
  const { manual, changes } = fieldChanges(item, was, fields)
  return {
    ...(manual ? { manual } : {}),
    ...(Object.keys(changes).length > 0 ? { changes } : {}),
  }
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
  if (item) return <Editor item={item} filing={on === 'category'} />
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

function Editor({ item, filing }: { item: TransactionDto; filing: boolean }) {
  const was = useMemo(() => fieldsOf(item), [item])
  const [fields, setFields] = useState(was)
  const [detail, setDetail] = useState<Detail>('category')
  const [step, setStep] = useState(filing ? 1 : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const categories = useQuery(categoriesQuery).data ?? []
  const accounts = (useQuery(accountsQuery).data ?? []).filter(
    ({ type, archivedAt, id }) =>
      WITH_ENTRIES.includes(type) && (!archivedAt || id === was.accountId),
  )

  const change = (next: Partial<EditFields>) =>
    setFields((current) => {
      const kind = next.kind ?? current.kind
      // An entry by hand takes its kind's side; a transfer keeps its own.
      const direction =
        item.manual && next.kind && kind !== 'transfer'
          ? kind === 'income'
            ? 'in'
            : 'out'
          : current.direction
      return { ...current, ...next, direction }
    })

  const body = bodyOf(item, was, fields)
  const changed = Object.keys(body).length > 0
  const cents = parseEurosToCents(fields.amount)
  const valid = !item.manual || (cents !== null && cents > 0)
  const letGo = useUnsaved(changed && !busy)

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
      await saveOperation(item.id, sent)
      haptic.done()
      letGo()
      router.back()
      toast({ text: 'Opération enregistrée' })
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

  function askRemove() {
    haptic.key()
    // A browser has no such question: that build is for screenshots only.
    if (Platform.OS === 'web') return void remove()
    Alert.alert('Supprimer cette opération ?', undefined, [
      { text: 'Garder', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => void remove() },
    ])
  }

  const back = () => setStep(0)
  const pages = {
    category: (
      <CategoryPage
        fields={fields}
        categories={categories}
        onChange={change}
        onBack={back}
        onPicked={(picked) => {
          change(picked)
          // « Classer »: a tap on a category files it at once.
          if (filing && picked.categoryId)
            return void save(bodyOf(item, was, { ...fields, ...picked }))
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
          onChange={change}
          onOpen={open}
        />
        {pages[detail]}
      </PanelPages>
      {step === 0 && (
        <SaveDock
          busy={busy}
          disabled={!changed || !valid}
          onSave={() => void save(body)}
          onDelete={item.manual ? askRemove : undefined}
        />
      )}
    </Sheet>
  )
}
