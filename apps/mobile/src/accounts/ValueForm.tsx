import { SNAPSHOT_WORDS } from '@capi/shared/account-values'
import { LARGE_AMOUNT_CENTS, signedCents } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { ChevronLeft, Minus, NotebookPen, Plus } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Alert, Platform, ScrollView, View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import { WeekCard } from '#/add/WeekCard'
import type { SnapshotDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'
import { removeSnapshot, saveSnapshot } from './queries'
import { valueDraft } from './value-draft'

const NOTE_MAX = 500

/**
 * Adds, corrects or deletes the value of an account on one day (a statement,
 * a balance read at the bank): the amount, its day for a new one, a note.
 * A balance may be below zero (an overdraft): its « − » key. Only a typed
 * value is deleted (#413, #939). A corrected value keeps its day, said in
 * the title.
 */
export function ValueForm({
  accountId,
  balance,
  today,
  snapshot,
  opening = 0,
  onDone,
  onBack,
  children,
}: {
  accountId: string
  /** A « Solde seul » account's balance (#775): its words, and its sign. */
  balance: boolean
  today: string
  /** The value to correct; a new one without it. */
  snapshot?: SnapshotDto
  /** Counts each opening from the list: the form starts again. */
  opening?: number
  /** Saved or deleted: the panel closes, or turns back to its list. */
  onDone: () => void
  /** Opened from the values' list: ‹ turns back to it. */
  onBack?: () => void
  /** Where the panel puts the form's page, and its keys at the foot. */
  children: (page: ReactNode, dock: ReactNode) => ReactNode
}) {
  const theme = useTheme()
  const words = balance ? SNAPSHOT_WORDS.balance : SNAPSHOT_WORDS.value
  const [draft, setDraft] = useState(() => valueDraft(snapshot, today))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState(opening)
  if (opened !== opening) {
    setOpened(opening)
    setDraft(valueDraft(snapshot, today))
    setError(null)
    setBusy(false)
  }
  const cents =
    draft.amount === '' ? null : signedCents(draft.amount, draft.sign)

  async function run(change: () => Promise<unknown>, said: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await change()
      haptic.done()
      void refreshAll()
      toast({ text: said })
      onDone()
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }
  const save = () => {
    if (cents === null) return
    void run(
      () =>
        saveSnapshot(accountId, draft.date, {
          valueCents: cents,
          // The phone does not show the invested amount: the day keeps its own.
          contributionsCents: snapshot?.contributionsCents ?? null,
          note: draft.note.trim() || null,
        }),
      `${words.label} du ${formatCalendarDate(draft.date)} : ${formatCents(cents)}`,
    )
  }
  const remove = () =>
    void run(
      () => removeSnapshot(accountId, draft.date),
      `${words.label} du ${formatCalendarDate(draft.date)} ${words.removed}`,
    )
  const turn = (sign: AmountSign) => {
    haptic.choice()
    setDraft((before) => ({ ...before, sign }))
  }

  const title = snapshot
    ? `${words.label} du ${formatCalendarDate(snapshot.date)}`
    : words.add
  const page = (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 190,
        gap: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onBack && (
          <RoundKey
            kind="card"
            label="Retour à l’historique"
            icon={ChevronLeft}
            onPress={() => {
              haptic.key()
              onBack()
            }}
          />
        )}
        <T
          size={22}
          weight={600}
          accessibilityRole="header"
          numberOfLines={2}
          style={{ flex: 1 }}
        >
          {title}
        </T>
      </View>
      <View
        style={{
          gap: 10,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {balance && (
          <RoundKey
            label={
              draft.sign === 'out'
                ? 'Solde négatif, le passer en positif'
                : 'Solde positif, le passer en négatif'
            }
            icon={draft.sign === 'out' ? Minus : Plus}
            kind={draft.sign === 'out' ? 'solid' : 'card'}
            onPress={() => turn(draft.sign === 'out' ? 'in' : 'out')}
          />
        )}
        <AmountField
          label={words.label}
          value={draft.amount}
          onChange={(amount) => setDraft((before) => ({ ...before, amount }))}
          size={48}
          color={theme.foreground}
          autoFocus={!snapshot}
          maxCents={LARGE_AMOUNT_CENTS}
        />
        <T size={48} weight={700} color={theme.muted} maxFontSizeMultiplier={1}>
          €
        </T>
      </View>
      {!snapshot && (
        <WeekCard
          value={draft.date}
          today={today}
          onChange={(date) => setDraft((before) => ({ ...before, date }))}
        />
      )}
      <TextField
        icon={NotebookPen}
        label="Note"
        value={draft.note}
        maxLength={NOTE_MAX}
        onChange={(note) => setDraft((before) => ({ ...before, note }))}
      />
    </ScrollView>
  )
  const dock = (
    <SaveDock
      onSave={save}
      busy={busy}
      disabled={cents === null}
      above={
        error && (
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            accessibilityRole="alert"
            style={{ textAlign: 'center' }}
          >
            {error}
          </T>
        )
      }
      onDelete={
        snapshot?.source === 'typed'
          ? () => {
              haptic.key()
              // A browser has no such question: that build is for screenshots only.
              if (Platform.OS === 'web') return remove()
              Alert.alert(
                `${words.removeTitle} du ${formatCalendarDate(snapshot.date)} ?`,
                'Le solde et l’historique du compte seront recalculés.',
                [
                  { text: 'Garder', style: 'cancel' },
                  {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: remove,
                  },
                ],
              )
            }
          : undefined
      }
    />
  )
  return children(page, dock)
}
