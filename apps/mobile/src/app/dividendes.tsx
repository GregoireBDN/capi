import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { accountQuery } from '#/accounts/queries'
import type { AccountDto, DividendDto, DividendsDto } from '#/api/types.gen'
import { DividendForm } from '#/investments/DividendForm'
import type { DividendLine } from '#/investments/DividendForm'
import { DividendList } from '#/investments/DividendsPanel'
import { FoundDividend } from '#/investments/FoundDividend'
import { dividendsQuery, positionsQuery } from '#/investments/queries'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * A PEA's or a compte-titres' dividends (#414), one half panel on `?account=`: their
 * list, whose rows and « Ajouter » turn to the form, a page of the same
 * panel; `&ajout=1` opens a new one straight away,
 * `&trouve=` one Capi found (#1658).
 */
export default function Dividends() {
  const params = useLocalSearchParams<{
    account: string
    ajout?: string
    trouve?: string
  }>()
  if (params.trouve)
    return (
      <Sheet>
        <FoundDividend accountId={params.account} announcedId={params.trouve} />
      </Sheet>
    )
  return <Typed accountId={params.account} add={params.ajout === '1'} />
}

function Typed({ accountId, add }: { accountId: string; add: boolean }) {
  const account = useQuery(accountQuery(accountId))
  const dividends = useQuery(dividendsQuery(accountId))
  const positions = useQuery(positionsQuery(accountId))
  const failed = account.isError
    ? account
    : dividends.isError
      ? dividends
      : null
  return (
    <Sheet>
      {account.data && dividends.data ? (
        <Pages
          account={account.data}
          data={dividends.data}
          lines={positions.data?.lines ?? []}
          add={add}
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
  data,
  lines,
  add,
}: {
  account: AccountDto
  data: DividendsDto
  lines: readonly DividendLine[]
  /** Opened to add one: the form alone, which closes the panel. */
  add: boolean
}) {
  const writable = account.archivedAt === null
  const [editing, setEditing] = useState<DividendDto | undefined>()
  const [step, setStep] = useState(0)
  // Each dividend opened from the list starts the form again.
  const [opened, setOpened] = useState(0)
  const form = (onDone: () => void, onBack?: () => void) => (
    <DividendForm
      key={opened}
      account={account}
      dividend={editing}
      dividends={data.dividends}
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
