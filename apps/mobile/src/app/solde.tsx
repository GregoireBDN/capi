import { valueHistoryKind } from '@capi/shared/account-values'
import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { Keyboard, View } from 'react-native'
import { accountQuery, performanceQuery } from '#/accounts/queries'
import { ValueForm } from '#/accounts/ValueForm'
import { ValueList } from '#/accounts/ValueList'
import type { AccountDto, SnapshotDto } from '#/api/types.gen'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * An account's typed values, one half panel: `?account=` opens a new value
 * or balance, `&date=` the one of that day to correct, `&liste=1` their
 * history first, whose rows and « Ajouter » turn to the form, a page of
 * the same panel.
 */
export default function ValuePanel() {
  const params = useLocalSearchParams<{
    account: string
    date?: string
    liste?: string
  }>()
  const account = useQuery(accountQuery(params.account))
  const performance = useQuery(performanceQuery(params.account))
  const failed = account.isError
    ? account
    : performance.isError
      ? performance
      : null
  return (
    <Sheet>
      {account.data && performance.data ? (
        <Pages
          account={account.data}
          snapshots={performance.data.snapshots}
          date={params.date}
          list={params.liste === '1'}
        />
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

function Pages({
  account,
  snapshots,
  date,
  list,
}: {
  account: AccountDto
  snapshots: SnapshotDto[]
  date?: string
  list: boolean
}) {
  const today = currentDay()
  const kind = valueHistoryKind(account)
  const writable = account.archivedAt === null
  const [editing, setEditing] = useState(() =>
    snapshots.find((snapshot) => snapshot.date === date),
  )
  const [step, setStep] = useState(list ? 0 : 1)
  // Each value opened from the list starts the form again.
  const [opened, setOpened] = useState(0)
  if (kind === null || (!writable && !list))
    return (
      <View style={{ padding: 18, paddingTop: 40 }}>
        <EmptyState icon={SearchX} title="Rien à saisir sur ce compte" />
      </View>
    )
  const done = () => {
    Keyboard.dismiss()
    if (list) setStep(0)
    else router.back()
  }
  return (
    <ValueForm
      opening={opened}
      accountId={account.id}
      balance={account.balanceOnly}
      today={today}
      snapshot={editing}
      onDone={done}
      onBack={list ? done : undefined}
    >
      {(page, dock) =>
        list ? (
          <>
            {/* The list turns to the form by a row or « Ajouter », the form
                back by its ‹: no finger slides between them. */}
            <PanelPages step={step} onStep={setStep} locked>
              {[
                <ValueList
                  key="list"
                  kind={kind}
                  snapshots={snapshots}
                  onEdit={
                    writable
                      ? (snapshot) => {
                          setEditing(snapshot)
                          setOpened((count) => count + 1)
                          setStep(1)
                        }
                      : undefined
                  }
                />,
                // Only while it shows: its field takes the keyboard.
                step === 1 ? page : <View key="none" />,
              ]}
            </PanelPages>
            {step === 1 && dock}
          </>
        ) : (
          <>
            {page}
            {dock}
          </>
        )
      }
    </ValueForm>
  )
}
