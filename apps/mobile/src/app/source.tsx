import {
  accountSource,
  balanceRefused,
  bankFeedsFor,
  changeWords,
  offeredSources,
  saveSource,
  SOURCE_LABELS,
  sourceErrorMessage,
  sourceStep,
} from '@capi/shared/account-source'
import type { SourceKind } from '@capi/shared/account-source'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Link, RefreshCw } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { accountQuery, importsQuery, updateAccount } from '#/accounts/queries'
import type { AccountDto, BankConnectionsDto } from '#/api/types.gen'
import { goToBank } from '#/bank/consent'
import { SOURCE_ICONS } from '#/bank/SourceRow'
import {
  bankApi,
  bankChanged,
  bankConnectionsQuery,
  renewConsent,
} from '#/bank/queries'
import { AnswerKey } from '#/ui/PanelParts'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { KeyboardDock, SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * `/source?id=` (#1524): where an account's operations come from, to
 * change. One card per source, the current one ringed, what the change does
 * in a few words, then « Enregistrer ».
 */
export default function Source() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const account = useQuery(accountQuery(id))
  const banks = useQuery(bankConnectionsQuery)
  const failed = account.isError ? account : banks.isError ? banks : null
  return (
    <Sheet>
      {account.data && banks.data ? (
        <Choices account={account.data} banks={banks.data} />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Choices({
  account,
  banks: { available, connections },
}: {
  account: AccountDto
  banks: BankConnectionsDto
}) {
  const theme = useTheme()
  const today = currentDay()
  const imports = useQuery(importsQuery)
  const [source] = useState(() => accountSource(account, connections, today))
  const [chosen, setChosen] = useState<SourceKind>(source.kind)
  const [busy, setBusy] = useState(false)
  const feeds = bankFeedsFor(account, connections, today)
  const feed = source.feed ?? feeds.at(0)
  const refused = balanceRefused(
    source,
    (imports.data ?? []).filter(({ accountId }) => accountId === account.id)
      .length,
  )
  const step = sourceStep(source, chosen, feeds)
  const colors: Record<SourceKind, string> = {
    bank: theme.chart1,
    file: theme.chart7,
    balance: theme.chart4,
  }
  const hints: Record<SourceKind, string | undefined> = {
    bank: source.renew ? 'À renouveler' : feed?.bankName,
    file: undefined,
    balance: refused ? 'Déjà des opérations' : undefined,
  }

  async function save() {
    setBusy(true)
    try {
      await saveSource(
        { accountId: account.id, from: source, to: chosen, feed },
        {
          setFeed: bankApi.setFeed,
          setBalanceOnly: (accountId, balanceOnly) =>
            updateAccount(accountId, { balanceOnly }),
        },
      )
      haptic.done()
      toast({ text: `Source : ${SOURCE_LABELS[chosen]}` })
      router.back()
    } catch (error) {
      haptic.refused()
      toastFailed(sourceErrorMessage(refusal(error)?.status ?? null))
    } finally {
      await Promise.all([bankChanged(), refreshAll()])
      setBusy(false)
    }
  }

  async function toBank(ask: () => Promise<{ url: string }>) {
    setBusy(true)
    await goToBank(ask, true)
    setBusy(false)
  }

  return (
    <>
      <PanelPage title="Source" foot={110}>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {offeredSources(source, available).map((kind) => (
            <AnswerKey
              key={kind}
              label={SOURCE_LABELS[kind]}
              hint={hints[kind]}
              icon={SOURCE_ICONS[kind]}
              color={colors[kind]}
              chosen={chosen === kind}
              chevron={false}
              disabled={busy || (kind === 'balance' && refused)}
              onPress={() => {
                haptic.key()
                setChosen(kind)
              }}
            />
          ))}
        </View>
        {/* Its room is kept: the panel's content never jumps. */}
        <T
          size={15.5}
          color={theme.muted}
          accessibilityLiveRegion="polite"
          style={{ minHeight: 22, textAlign: 'center' }}
        >
          {changeWords(source.kind, chosen) ?? ''}
        </T>
      </PanelPage>
      {step === 'renew' && source.feed ? (
        <KeyboardDock>
          <Button
            icon={RefreshCw}
            label="Renouveler"
            busy={busy}
            onPress={() => {
              const { connectionId } = source.feed!
              void toBank(() => renewConsent(connectionId))
            }}
          />
        </KeyboardDock>
      ) : step === 'link' ? (
        <KeyboardDock>
          <Button
            icon={Link}
            label="Relier ma banque"
            onPress={() => {
              haptic.open()
              router.replace('/banque')
            }}
          />
        </KeyboardDock>
      ) : (
        <SaveDock
          onSave={() => void save()}
          busy={busy}
          disabled={step === 'same'}
        />
      )}
    </>
  )
}
