import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { accountQuery } from '#/accounts/queries'
import type { DividendDto, DividendsDto } from '#/api/types.gen'
import { DividendForm, DividendList } from '#/investments/DividendsPanel'
import type { DividendLine } from '#/investments/DividendsPanel'
import { dividendsQuery, positionsQuery } from '#/investments/queries'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * A compte-titres' dividends (#414), one half panel on `?account=`: their
 * list, whose rows and « Ajouter » turn to the form, a page of the same
 * panel; `&ajout=1` opens a new one straight away.
 */
export default function Dividends() {
  const params = useLocalSearchParams<{ account: string; ajout?: string }>()
  const account = useQuery(accountQuery(params.account))
  const dividends = useQuery(dividendsQuery(params.account))
  const positions = useQuery(positionsQuery(params.account))
  const failed = account.isError
    ? account
    : dividends.isError
      ? dividends
      : null
  return (
    <Sheet>
      {account.data && dividends.data ? (
        <Pages
          accountId={params.account}
          data={dividends.data}
          lines={positions.data?.lines ?? []}
          writable={account.data.archivedAt === null}
          add={params.ajout === '1'}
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
  accountId,
  data,
  lines,
  writable,
  add,
}: {
  accountId: string
  data: DividendsDto
  lines: readonly DividendLine[]
  writable: boolean
  /** Opened to add one: the form alone, which closes the panel. */
  add: boolean
}) {
  const [editing, setEditing] = useState<DividendDto | undefined>()
  const [step, setStep] = useState(0)
  // Each dividend opened from the list starts the form again.
  const [opened, setOpened] = useState(0)
  const form = (onDone: () => void, onBack?: () => void) => (
    <DividendForm
      key={opened}
      accountId={accountId}
      dividend={editing}
      lines={lines}
      today={currentDay()}
      onDone={onDone}
      onBack={onBack}
    >
      {(page, dock) =>
        onBack ? (
          <>
            {/* The list turns to the form by a row or « Ajouter », the form
                back by its ‹: no finger slides between them. */}
            <PanelPages step={step} onStep={setStep} locked>
              {[
                <DividendList
                  key="list"
                  data={data}
                  onEdit={
                    writable
                      ? (dividend) => {
                          setEditing(dividend)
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
    </DividendForm>
  )
  if (add && writable) return form(() => router.back())
  const back = () => setStep(0)
  return form(back, back)
}
