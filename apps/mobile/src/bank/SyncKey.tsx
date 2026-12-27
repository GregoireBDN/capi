import { feedsOf, readableBanks } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'
import { isWallet, lastImportDay, readLately } from '@capi/shared/sync-all'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { importsQuery } from '#/accounts/queries'
import { keepSyncedAt, syncedAt } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { openReads } from '#/statements/run'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { bankConnectionsQuery, bankError, banksRead } from './queries'
import { readEverything } from './sync'

const HEIGHT = 58
/** What the key shows filled before the first account answers. */
const START = 0.15

/**
 * « Importer » on the home screen (#1478, #1502, the owner's « Grande
 * pastille bleue », 2026-12-26): one key for everything connected, whatever
 * it is, so it names no bank or account, with the day of the last import.
 * Every bank is read into statements to confirm and the wallets on their
 * chains; while it reads, the key fills account after account. Then the
 * steps: each statement on its page, the accounts with nothing new, how the
 * placements moved. The key leaves for an hour after a read that went well,
 * and is never there with nothing connected.
 */
export function SyncKey() {
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const imports = useQuery(importsQuery)
  const cryptoOn = useModules()('crypto')
  const [at, setAt] = useState(syncedAt)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)

  const today = currentDay()
  const readable = readableBanks(banks.data?.connections ?? [], today)
  const wallets = cryptoOn && (accounts.data ?? []).some(isWallet)
  const total =
    readable.reduce((count, bank) => count + feedsOf(bank).length, 0) +
    Number(wallets)
  const last = lastImportDay(at, imports.data ?? [], accounts.data ?? [])

  const read = async () => {
    haptic.key()
    setBusy(true)
    setDone(0)
    try {
      const { reads, upToDate, placements, problem } = await readEverything(
        readable,
        wallets,
        () => setDone((count) => count + 1),
      )
      if (problem) {
        haptic.refused()
        toast({ text: problem })
      } else {
        haptic.done()
        const now = Date.now()
        keepSyncedAt(now)
        setAt(now)
      }
      const unchanged = upToDate
        .map((id) => accounts.data?.find((account) => account.id === id)?.name)
        .filter((name) => name !== undefined)
      openReads(reads, { unchanged, placements })
    } catch (error) {
      haptic.refused()
      toast({ text: bankError(error) })
    } finally {
      setBusy(false)
      // Balances, values and what is to do may all have moved.
      void banksRead()
    }
  }

  if (!busy && (readLately(at, Date.now()) || total === 0)) return null
  const end = busy
    ? `${done} / ${total}`
    : last && formatShortDay(last, today.slice(0, 4))
  return (
    <KeyFace
      busy={busy}
      filled={Math.max(done, START) / total}
      end={end}
      onPress={() => void read()}
    />
  )
}

/** The key itself: blue, filling from the left while the accounts come. */
function KeyFace({
  busy,
  filled,
  end,
  onPress,
}: {
  busy: boolean
  /** From 0 to 1, read while `busy`. */
  filled: number
  end: string | null | false
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      disabled={busy}
      accessibilityLabel={
        busy ? 'Import en cours' : `Importer${end ? `, ${end}` : ''}`
      }
      accessibilityState={{ busy }}
      onPress={onPress}
      style={{
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingHorizontal: 22,
        gap: 13,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
        backgroundColor: theme.primary,
        boxShadow: theme.shadow,
      }}
    >
      {/* Fills as the accounts come, one after the other. */}
      {busy && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: `${filled * 100}%`,
            backgroundColor: theme.onPrimary,
            opacity: 0.2,
          }}
        />
      )}
      {busy ? (
        <ActivityIndicator color={theme.onPrimary} />
      ) : (
        <Download size={22} color={theme.onPrimary} />
      )}
      <T weight={600} color={theme.onPrimary} style={{ flex: 1 }}>
        {busy ? 'Lecture…' : 'Importer'}
      </T>
      {end && (
        <T
          size={16.5}
          color={theme.onPrimary}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ opacity: 0.8 }}
        >
          {end}
        </T>
      )}
    </Press>
  )
}
