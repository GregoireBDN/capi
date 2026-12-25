import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { keepDraft, keptDraft } from '#/lib/device'
import { accountsQuery, categoriesQuery, useModules } from '#/lib/queries'
import { accountsOf, newDraft } from './draft'
import type { Person } from '@capi/shared/shares'
import type { EntryKind } from '@capi/shared/manual-entry'
import type { Draft } from './draft'
import { readEntry } from './entry'
import { draftOf, draftText } from './kept-draft'
import { voucherDayQuery } from './queries'

/** How long after the last key the phone writes the draft down. */
const KEEP_AFTER_MS = 400

/**
 * The panel's draft. The phone keeps it while the panel is open, so an app
 * closed in the middle finds it again; a panel that closes (saved, or
 * « Abandonner ») forgets it.
 */
export function useDraft(
  today: string,
  start: {
    categoryId?: string
    payer?: Person
    accountId?: string
    kind?: EntryKind
    /** An entry that waits on the phone, opened to be corrected. */
    from?: Draft
  } = {},
) {
  const [{ draft, resumed }, setState] = useState(() => {
    // Opened on a category (a budget, an envelope), on who paid (their
    // page) or on an account (its page): a new entry, always.
    const fresh = Boolean(
      start.from ?? start.categoryId ?? start.payer ?? start.accountId,
    )
    const kept = fresh ? null : draftOf(keptDraft(), today)
    return {
      draft: start.from ?? kept ?? newDraft(today, start),
      resumed: kept !== null,
    }
  })
  const closed = useRef(false)
  useEffect(() => {
    if (closed.current) return
    const timer = setTimeout(() => keepDraft(draftText(draft)), KEEP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [draft])
  useEffect(() => () => keepDraft(null), [])
  return {
    draft,
    /** The draft came back from an earlier, unfinished entry. */
    resumed,
    change: (next: Partial<Draft>) =>
      setState((current) => ({
        ...current,
        draft: { ...current.draft, ...next },
      })),
    /** « Effacer »: a blank entry. */
    restart: () => setState({ draft: newDraft(today), resumed: false }),
    /** Saved: nothing is written down any more. */
    forget: () => {
      closed.current = true
      keepDraft(null)
    },
  }
}

/**
 * The draft read with what the server knows. `offline`: Capi is open without
 * a network, where sharing and a receipt, which take several calls, are not
 * offered (#1353).
 */
export function useEntry(draft: Draft, offline = false) {
  const isOn = useModules()
  const categories = useQuery(categoriesQuery).data ?? []
  const accounts = useQuery(accountsQuery).data ?? []
  const category = categories.find(({ id }) => id === draft.categoryId)
  const { account } = accountsOf(accounts, draft, category)
  const voucher = account?.type === 'meal_voucher'
  const paid = useQuery({
    ...voucherDayQuery(account?.id ?? '', draft.date),
    enabled: voucher,
  }).data
  const entry = readEntry(draft, {
    categories,
    accounts,
    sharedOn: !offline && isOn('shared-expenses'),
    voucherPaidCents: voucher ? (paid ?? 0) : 0,
  })
  return {
    categories,
    accounts,
    entry,
    receipts: !offline && isOn('documents'),
  }
}
