import { balanceOnlyAccounts, typedBalances } from '@capi/shared/account-values'
import { LARGE_AMOUNT_CENTS, readAmountInput } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { plural } from '@capi/shared/plural'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { PiggyBank } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, TextInput, View } from 'react-native'
import { saveSnapshot } from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/** What a field keeps of what is typed: an amount, with « - » in front. */
function typedBalance(text: string): string | null {
  const read = readAmountInput(text, LARGE_AMOUNT_CENTS)
  if (!read) return null
  return read.sign === 'out' ? `-${read.amount}` : read.amount
}

/**
 * « Mes soldes » (#775): every « Solde seul » account on one half panel,
 * its last balance under its name and a field for today's. Only the fields
 * typed are saved, each as the account's balance at the end of today; one
 * that fails leaves the others saved. Opened from « À faire » or from
 * Patrimoine.
 */
export default function Balances() {
  const accounts = useQuery(accountsQuery)
  return (
    <Sheet>
      {accounts.data ? (
        <Fields accounts={balanceOnlyAccounts(accounts.data)} />
      ) : (
        accounts.isError && (
          <LoadError
            error={accounts.error}
            busy={accounts.isFetching}
            onRetry={() => void accounts.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Fields({ accounts }: { accounts: AccountDto[] }) {
  const theme = useTheme()
  const today = currentDay()
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const entries = typedBalances(accounts, typed)

  async function save() {
    if (busy) return
    setBusy(true)
    setError(null)
    const results = await Promise.allSettled(
      entries.map(({ account, cents }) =>
        saveSnapshot(account.id, today, {
          valueCents: cents ?? 0,
          contributionsCents: null,
          note: null,
        }),
      ),
    )
    void refreshAll()
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) {
      haptic.refused()
      setError(saveFailure(failed.reason))
      setBusy(false)
      return
    }
    haptic.done()
    toast({ text: `${plural(results.length, 'solde')} à jour` })
    router.back()
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 120,
          gap: 16,
        }}
      >
        <View style={{ gap: 2 }}>
          <T size={22} weight={600} accessibilityRole="header">
            Mes soldes
          </T>
          <T size={16} color={theme.muted}>
            Au {formatShortDay(today, today.slice(0, 4))}
          </T>
        </View>
        {accounts.length === 0 ? (
          <EmptyState icon={PiggyBank} title="Aucun compte en « Solde seul »" />
        ) : (
          <Card style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
            {accounts.map((account) => (
              <BalanceLine
                key={account.id}
                account={account}
                value={typed[account.id] ?? ''}
                onChange={(text) =>
                  setTyped((before) => ({ ...before, [account.id]: text }))
                }
              />
            ))}
          </Card>
        )}
      </ScrollView>
      <SaveDock
        onSave={() => void save()}
        busy={busy}
        disabled={
          entries.length === 0 || entries.some(({ cents }) => cents === null)
        }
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
      />
    </View>
  )
}

/** One account: its name and last balance, then today's in a field. */
function BalanceLine({
  account,
  value,
  onChange,
}: {
  account: AccountDto
  value: string
  onChange: (text: string) => void
}) {
  const theme = useTheme()
  const last =
    account.balanceCents === null ? null : formatCents(account.balanceCents)
  return (
    <View
      style={{
        minHeight: 64,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flex: 1 }}>
        <T size={18} weight={600} numberOfLines={1}>
          {account.name}
        </T>
        <T size={15.5} tabular color={theme.muted} numberOfLines={1}>
          {last ?? 'aucun solde'}
        </T>
      </View>
      <TextInput
        accessibilityLabel={`Solde de ${account.name} aujourd’hui`}
        value={value}
        placeholder={last?.replace(/\s?€$/, '') ?? '0,00'}
        placeholderTextColor={theme.muted}
        // The decimal keyboard has no « - »: an overdraft needs this one.
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        maxFontSizeMultiplier={LARGEST_TEXT}
        selectionColor={theme.primary}
        onChangeText={(text) => {
          const next = typedBalance(text)
          if (next !== null) onChange(next)
        }}
        style={{
          width: 132,
          minHeight: 48,
          borderRadius: radii.control,
          paddingHorizontal: 12,
          textAlign: 'right',
          fontSize: 18,
          fontFamily: face(600),
          fontVariant: ['tabular-nums'],
          color: theme.foreground,
          backgroundColor: theme.control,
        }}
      />
    </View>
  )
}
