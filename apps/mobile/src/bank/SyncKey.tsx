import { readableBanks } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import {
  afterSteps,
  banksDue,
  isWallet,
  readToday,
  syncFace,
  waitingReads,
} from '@capi/shared/sync-all'
import type { SyncFace } from '@capi/shared/sync-all'
import { focusManager, useQuery } from '@tanstack/react-query'
import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { importsQuery } from '#/accounts/queries'
import { lookingAtExample } from '#/lib/example'
import { haptic } from '#/lib/haptics'
import { accountsQuery, useModules } from '#/lib/queries'
import { openReads, readStatements } from '#/statements/run'
import { toastFailed } from '#/ui/Toast'
import { bankConnectionsQuery, bankError, banksRead } from './queries'
import { dayRead, useDayRead } from './sync'
import { SyncKeyFace } from './SyncKeyFace'

/**
 * What the banks brought, on the home screen (#1831, the owner's « La
 * touche bleue », 2026-12-31; it was « Importer », #1478, #1502). The first
 * opening of the day reads every bank and wallet by itself; the key keeps
 * its place meanwhile, pale, then says it: blue with the number of new
 * operations, or « À jour ». A press opens the steps: each statement to
 * confirm on its page, the accounts with nothing new, how the placements
 * moved. Nothing enters an account before it is confirmed there.
 */
export function SyncKey() {
  const state = useDayRead()
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const imports = useQuery(importsQuery)
  const cryptoOn = useModules()('crypto')
  const [opening, setOpening] = useState(false)

  const today = currentDay()
  const connections = banks.data?.connections ?? []
  const ready = Boolean(banks.data && accounts.data && imports.data)
  const sources = {
    banks: readableBanks(connections, today).length > 0,
    wallets: cryptoOn && (accounts.data ?? []).some(isWallet),
  }
  const open = useEffectEvent(() => {
    if (ready && !lookingAtExample()) void dayRead.open(sources)
  })
  // Capi is back in front, perhaps on another day.
  useEffect(
    () => focusManager.subscribe((focused) => void (focused && open())),
    [],
  )
  useFocusEffect(
    useCallback(() => {
      if (ready) open()
    }, [ready]),
  )

  const waiting = waitingReads(imports.data ?? [])
  const face = syncFace({
    reading: state.reading,
    waiting,
    due:
      readToday(state.at, today) &&
      banksDue(connections, imports.data ?? [], today).length > 0,
    justRead: state.justRead,
  })
  if (!face) return null

  const failed = (words: string) => {
    haptic.refused()
    toastFailed(words)
  }
  const again = async () => {
    haptic.key()
    try {
      const problem = await dayRead.again(sources)
      if (problem) failed(problem)
      else haptic.done()
    } catch (error) {
      failed(bankError(error))
    }
  }
  const confirm = async () => {
    haptic.key()
    setOpening(true)
    try {
      openReads(
        await readStatements(waiting.map(({ id }) => id)),
        dayRead.takeAfter(),
      )
    } catch (error) {
      failed(bankError(error))
      void banksRead()
    } finally {
      setOpening(false)
    }
  }
  return (
    <SyncKeyFace
      face={face}
      opens={opensSteps(face, afterSteps(state.after).length)}
      busy={opening}
      filled={state.total > 0 ? state.done / state.total : 0}
      onPress={() => void (face.kind === 'again' ? again() : confirm())}
    />
  )
}

/** « À jour » opens the summary while it has something to tell. */
const opensSteps = (face: NonNullable<SyncFace>, steps: number) =>
  face.kind === 'news' || (face.kind === 'upToDate' && steps > 0)
