import { SNAPSHOT_WORDS } from '@capi/shared/account-values'
import { signedCents } from '@capi/shared/amounts'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { lastValueFacts } from '@capi/shared/panel-facts'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type {
  AccountDto,
  AccountPerformanceDto,
  SnapshotDto,
} from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { toast } from '#/ui/Toast'
import { removeSnapshot, saveSnapshot } from './queries'
import { valueDraft } from './value-draft'
import type { ValueDraft } from './value-draft'
import { investedOf, ValueExtras } from './ValueExtras'

/**
 * What « Supprimer » takes off: a typed value, or the statement a value comes
 * from (#1281). Nothing for a value computed without a statement.
 */
function deletionOf(
  snapshot: SnapshotDto,
  words: { removeTitle: string },
  statement: unknown,
) {
  const day = formatCalendarDate(snapshot.date)
  if (snapshot.source === 'typed')
    return {
      day,
      label: undefined,
      title: `${words.removeTitle} du ${day} ?`,
      about: 'Le solde et l’historique du compte seront recalculés.',
      action: 'Supprimer',
    }
  if (!statement) return null
  return {
    day,
    label: 'Supprimer le relevé',
    title: `Supprimer le relevé du ${day} ?`,
    about:
      'Ses lignes et la valeur qu’elles donnaient seront retirées ; les valeurs saisies restent.',
    action: 'Supprimer',
  }
}

/**
 * Adds, corrects or deletes the value of an account on one day (a statement,
 * a balance read at the bank): the account on its card with the value known
 * before (#1631), the amount, its day for a new one, a note. A balance may be
 * below zero (an overdraft): its « − » key. Only a typed value is deleted
 * (#413, #939). A corrected value keeps its day, said on the card.
 */
export function ValueForm({
  account,
  last,
  today,
  snapshot,
  invested,
  statement,
  opening = 0,
  onDone,
  onBack,
  children,
}: {
  /** A « Solde seul » account's balance (#775) has its words, and its sign. */
  account: AccountDto
  /** The latest value or balance, said on the card of a new one. */
  last: Pick<AccountPerformanceDto, 'valueCents' | 'valueDate'>
  today: string
  /** The value to correct; a new one without it. */
  snapshot?: SnapshotDto
  /**
   * An investment's value (#360): it can carry « Investi à cette date »,
   * under « Plus d’options »; a new one starts on `startCents`.
   */
  invested?: { startCents: number | null }
  /**
   * The statement of the lines this day's value comes from (#1281): the
   * value is not typed, so « Supprimer le relevé » takes the statement off.
   */
  statement?: { remove: () => Promise<unknown> }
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
  const { id: accountId, balanceOnly: balance } = account
  const words = balance ? SNAPSHOT_WORDS.balance : SNAPSHOT_WORDS.value
  const start = () => valueDraft(snapshot, today, invested?.startCents)
  const [draft, setDraft] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState(opening)
  if (opened !== opening) {
    setOpened(opening)
    setDraft(start())
    setError(null)
    setBusy(false)
  }
  const set = (change: Partial<ValueDraft>) =>
    setDraft((before) => ({ ...before, ...change }))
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
  const { cents: investedCents, wrong: investedWrong } = investedOf(
    draft.invested,
  )
  const save = () => {
    if (cents === null || investedWrong) return
    void run(
      () =>
        saveSnapshot(accountId, draft.date, {
          valueCents: cents,
          // Where it is not shown, the day keeps its own.
          contributionsCents: invested
            ? investedCents
            : (snapshot?.contributionsCents ?? null),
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
  const what = snapshot ? deletionOf(snapshot, words, statement) : null
  const deletion = what && {
    ...what,
    run: () =>
      statement && snapshot?.source !== 'typed'
        ? void run(statement.remove, `Relevé du ${what.day} supprimé`)
        : remove(),
  }

  return (
    <MoneyForm
      badge={accountBadge(account.type, theme)}
      name={account.name}
      gesture={
        snapshot
          ? `${words.label} du ${formatCalendarDate(snapshot.date)}`
          : words.gesture
      }
      facts={snapshot ? [] : lastValueFacts(last, today)}
      amount={{
        label: words.label,
        value: draft.amount,
        onChange: (amount) => set({ amount }),
        autoFocus: !snapshot,
        sign: draft.sign,
        onTurn: balance ? (sign) => set({ sign }) : undefined,
      }}
      // A value corrected keeps its day, said on its card.
      day={
        snapshot
          ? undefined
          : { value: draft.date, onChange: (date) => set({ date }) }
      }
      today={today}
      onBack={onBack}
      refusal={error}
      more={
        <ValueExtras
          key={opened}
          draft={draft}
          set={set}
          withInvested={invested !== undefined}
          open={
            Boolean(snapshot?.note) ||
            (invested !== undefined && snapshot?.contributionsCents != null)
          }
        />
      }
      save={{
        busy,
        disabled: cents === null || investedWrong,
        onSave: save,
        deleteLabel: deletion?.label,
        onDelete: deletion ? () => ask(deletion) : undefined,
      }}
    >
      {children}
    </MoneyForm>
  )
}
