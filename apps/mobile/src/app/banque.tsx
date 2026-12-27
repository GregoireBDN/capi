import {
  connectedLabel,
  consentLeft,
  feedsOf,
  findBanks,
  inOrder,
  suggestFeeds,
  withFeed,
} from '@capi/shared/bank-connection'
import type { Feeds } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import { welcomeBankFeeds } from '@capi/shared/welcome'
import { formatShortDay } from '@capi/shared/period'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft, RefreshCw, Search, Unlink } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  View,
} from 'react-native'
import type {
  AccountDto,
  BankConnectionDto,
  ConnectedBankAccountDto,
} from '#/api/types.gen'
import { createAccount } from '#/accounts/queries'
import { RenewSoon } from '#/bank/BankCard'
import { BankTile } from '#/bank/BankTile'
import { goToBank } from '#/bank/consent'
import {
  bankChanged,
  bankConnectionsQuery,
  bankError,
  banksQuery,
  endConnection,
  renewConsent,
  saveFeed,
  startConsent,
} from '#/bank/queries'
import { updateBank } from '#/bank/update'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery, refreshAll } from '#/lib/queries'
import { welcomeIsLeft } from '#/lib/welcome'
import { useTheme } from '#/lib/theme'
import { takesImports } from '#/statements/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'

/** A page of the panel: its title, then what it holds, scrolled. */
function Page({
  title,
  leading,
  children,
}: {
  title: string
  leading?: ReactNode
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 48,
        gap: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        {leading}
        <T
          size={22}
          weight={600}
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {title}
        </T>
      </View>
      {children}
    </ScrollView>
  )
}

/**
 * `/banque` (#1502), the web's two bank panels as one half panel: without
 * `id`, « Ma banque », the banks to connect; with it, a connected bank's
 * own: which account each of its accounts feeds, « Renouveler », « Ne plus
 * relier ».
 */
export default function Bank() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const accounts = useQuery(accountsQuery)
  const failed = accounts.isError && !accounts.data
  return (
    <Sheet>
      {failed ? (
        <LoadError
          error={accounts.error}
          busy={accounts.isFetching}
          onRetry={() => void accounts.refetch()}
        />
      ) : (
        accounts.data &&
        (id ? (
          <Connected id={id} accounts={accounts.data.filter(takesImports)} />
        ) : (
          <Banks accounts={accounts.data} />
        ))
      )}
    </Sheet>
  )
}

/** « Ma banque »: one tap goes to the bank's page. */
function Banks({ accounts }: { accounts: readonly AccountDto[] }) {
  const theme = useTheme()
  const banks = useQuery(banksQuery)
  const [query, setQuery] = useState('')
  const [going, setGoing] = useState<string | null>(null)
  const found = findBanks(banks.data ?? [], accounts, query)
  return (
    <Page title="Ma banque">
      <TextField
        icon={Search}
        label="Rechercher"
        accessibilityLabel="Rechercher une banque"
        autoCorrect={false}
        value={query}
        onChange={setQuery}
      />
      {banks.isPending && (
        <View
          accessibilityLabel="Chargement des banques"
          style={{
            height: 260,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {banks.isError && (
        <T color={theme.destructive} accessibilityRole="alert">
          {bankError(banks.error)}
        </T>
      )}
      {banks.isSuccess && found.length === 0 && (
        <T color={theme.muted}>Aucune banque.</T>
      )}
      {found.length > 0 && (
        <Card
          style={{ paddingVertical: 4, opacity: going === null ? 1 : 0.6 }}
          pointerEvents={going === null ? 'auto' : 'none'}
        >
          {found.map((bank) => (
            <Row
              key={`${bank.provider}:${bank.name}`}
              leading={<BankTile name={bank.name} />}
              title={bank.name}
              trailing={
                going === bank.name ? (
                  <ActivityIndicator color={theme.muted} />
                ) : undefined
              }
              onPress={() => {
                haptic.choice()
                setGoing(bank.name)
                void goToBank(() => startConsent(bank), true).finally(() =>
                  setGoing(null),
                )
              }}
            />
          ))}
        </Card>
      )}
    </Page>
  )
}

/** No account of Capi: the bank account feeds none. */
const NONE = 'none'

function Connected({
  id,
  accounts,
}: {
  id: string
  /** The accounts a bank may feed. */
  accounts: readonly AccountDto[]
}) {
  const theme = useTheme()
  const banks = useQuery(bankConnectionsQuery)
  const connection = banks.data?.connections.find((bank) => bank.id === id)
  // A new bank: nothing is fed yet, the accounts guessed wait for the key.
  const [draft, setDraft] = useState<Feeds | null>(null)
  /** The bank account whose Capi account is chosen on the second page. */
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  // From the welcome: the accounts fed are chosen for the user, made when
  // they lack, and the bank is read at once (the owner, 2026-12-27).
  const chosenForWelcome = useRef(false)
  useEffect(() => {
    const fresh =
      connection?.state === 'active' && feedsOf(connection).length === 0
    if (!connection || !fresh || chosenForWelcome.current) return
    if (!welcomeIsLeft()) return
    chosenForWelcome.current = true
    setBusy(true)
    void (async () => {
      try {
        const feeds = await welcomeBankFeeds(
          connection.accounts,
          accounts.map((account) => ({ ...account, takesImports: true })),
          (kind, name) => createAccount({ name, type: kind }),
        )
        await refreshAll()
        await updateBank(connection, feeds)
      } catch (error) {
        haptic.refused()
        toast({ text: bankError(error) })
      } finally {
        setBusy(false)
      }
    })()
  }, [connection, accounts])
  if (!connection)
    return banks.isError ? (
      <LoadError
        error={banks.error}
        busy={banks.isFetching}
        onRetry={() => void banks.refetch()}
      />
    ) : (
      banks.data && (
        <Page title="Ma banque">
          <T color={theme.muted}>Cette banque n’est plus reliée.</T>
        </Page>
      )
    )
  const first =
    connection.state === 'active' && feedsOf(connection).length === 0
  const saved: Feeds = Object.fromEntries(
    connection.accounts.map((account) => [account.id, account.accountId]),
  )
  const feeds = first ? (draft ?? suggestFeeds(connection, accounts)) : saved
  const chosen = connection.accounts.find(
    ({ id: opened }) => opened === chosenId,
  )
  const choose = (accountId: string | null) => {
    if (!chosen) return
    setStep(0)
    if (first) return setDraft(withFeed(feeds, chosen.id, accountId))
    setBusy(true)
    saveFeed({ id, connectedAccountId: chosen.id, accountId })
      .catch((error: unknown) => {
        haptic.refused()
        toast({ text: bankError(error) })
      })
      .finally(() => setBusy(false))
  }
  const run = (work: () => Promise<void>) => {
    haptic.key()
    setBusy(true)
    void work().finally(() => setBusy(false))
  }
  return (
    <PanelPages step={step} onStep={setStep} locked={step === 0}>
      <Page
        title={connection.bankName}
        leading={<BankTile name={connection.bankName} />}
      >
        {!first && <ConsentEnd connection={connection} />}
        <FeedRows
          connection={connection}
          accounts={accounts}
          feeds={feeds}
          disabled={busy}
          onChoose={(opened) => {
            haptic.open()
            setChosenId(opened)
            setStep(1)
          }}
        />
        <View style={{ gap: 10 }}>
          {first ? (
            <Button
              icon={RefreshCw}
              label="Mettre à jour"
              busy={busy}
              disabled={!Object.values(feeds).some(Boolean)}
              onPress={() => run(() => updateBank(connection, feeds))}
            />
          ) : (
            <Button
              icon={RefreshCw}
              label="Renouveler"
              busy={busy}
              onPress={() => run(() => goToBank(() => renewConsent(id), true))}
            />
          )}
          <EndKey connection={connection} disabled={busy} />
        </View>
      </Page>
      <Page
        title={chosen ? connectedLabel(chosen, connection.accounts) : ''}
        leading={
          <Press
            accessibilityLabel={`Retour à ${connection.bankName}`}
            onPress={() => {
              haptic.key()
              setStep(0)
            }}
            style={{
              width: 44,
              height: 44,
              marginLeft: -10,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ChevronLeft size={26} color={theme.primary} />
          </Press>
        }
      >
        <Card style={{ padding: 8 }}>
          <ChoiceRows
            options={[
              { value: NONE, label: 'Aucun' },
              ...accounts.map((account) => ({
                value: account.id,
                label: account.name,
                icon: ACCOUNT_ICONS[account.type].icon,
              })),
            ]}
            value={chosen ? (feeds[chosen.id] ?? NONE) : null}
            onChange={(value) => choose(value === NONE ? null : value)}
          />
        </Card>
      </Page>
    </PanelPages>
  )
}

/** The consent's last day, amber in its last week; nothing once over. */
function ConsentEnd({ connection }: { connection: BankConnectionDto }) {
  const theme = useTheme()
  const today = currentDay()
  const left = consentLeft(connection, today)
  if (!left) return null
  if (left.soon) return <RenewSoon until={left.until} today={today} />
  return (
    <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
      Accord jusqu’au {formatShortDay(left.until, today.slice(0, 4))}
    </T>
  )
}

/** Each account of the bank, and the one it feeds in Capi. */
function FeedRows({
  connection,
  accounts,
  feeds,
  disabled,
  onChoose,
}: {
  connection: BankConnectionDto
  accounts: readonly AccountDto[]
  feeds: Feeds
  disabled: boolean
  onChoose: (connectedAccountId: string) => void
}) {
  const theme = useTheme()
  return (
    <Card
      style={{ paddingVertical: 4, opacity: disabled ? 0.6 : 1 }}
      pointerEvents={disabled ? 'none' : 'auto'}
    >
      {inOrder(connection.accounts).map((opened) => {
        const fed = accounts.find(({ id }) => id === feeds[opened.id])
        const euros = opened.currency === 'EUR'
        const { icon } = ACCOUNT_ICONS[kindIcon(opened)]
        return (
          <Row
            key={opened.id}
            leading={
              <Disc icon={icon} color={fed ? theme.primary : null} size={44} />
            }
            title={fed ? fed.name : euros ? 'Aucun' : `En ${opened.currency}`}
            subtitle={connectedLabel(opened, connection.accounts)}
            onPress={euros ? () => onChoose(opened.id) : undefined}
          />
        )
      })}
    </Card>
  )
}

const kindIcon = ({ kind }: ConnectedBankAccountDto) =>
  kind === 'savings' ? 'savings' : 'checking'

/** « Ne plus relier », asked again: a new consent is needed to come back. */
function EndKey({
  connection,
  disabled,
}: {
  connection: BankConnectionDto
  disabled: boolean
}) {
  const [busy, setBusy] = useState(false)
  const end = async () => {
    setBusy(true)
    try {
      const { consentEnded } = await endConnection(connection.id)
      await bankChanged()
      haptic.done()
      router.back()
      toast({
        text: consentEnded
          ? `${connection.bankName} n’est plus reliée`
          : `Retirez aussi l’accès sur le site de ${connection.bankName}`,
      })
    } catch (error) {
      haptic.refused()
      toast({ text: bankError(error) })
      setBusy(false)
    }
  }
  return (
    <Button
      kind="danger"
      icon={Unlink}
      label="Ne plus relier"
      busy={busy}
      disabled={disabled}
      onPress={() => {
        // A browser has no such question: that build is for screenshots only.
        if (Platform.OS === 'web') return void end()
        haptic.key()
        Alert.alert(
          `Ne plus relier ${connection.bankName} ?`,
          'Vos opérations restent dans Capi.',
          [
            { text: 'Annuler', style: 'cancel' },
            {
              text: 'Ne plus relier',
              style: 'destructive',
              onPress: () => void end(),
            },
          ],
        )
      }}
    />
  )
}
