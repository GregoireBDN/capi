import { AccountEnvelopes } from '#/envelopes/AccountEnvelopes'
import { SplitKeyRow } from '#/envelopes/SplitKeyRow'
import { changeSincePrevious } from '@capi/shared/account-page'
import { balanceDue } from '@capi/shared/accounts'
import { maskAmount } from '@capi/shared/discreet'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { useQuery } from '@tanstack/react-query'
import { ClockAlert, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { HeadMain } from '#/nav/HeadMain'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'
import { MoreSection } from './MoreSection'
import { openValue } from './open'
import { performanceQuery } from './queries'
import { SavingsInterest } from './SavingsInterest'
import { ValuesRow } from './ValuesRow'

const signed = (cents: number) =>
  maskAmount(cents > 0 ? `+${formatCents(cents)}` : formatCents(cents))

/**
 * Under the balance: its day, amber with a clock once it is due, then the
 * change since the balance before in its colour.
 */
function BalanceDay({
  day,
  stale,
  change,
  tone,
}: {
  /** « 31 oct. » */
  day: string
  stale: boolean
  /** « +120,00 € depuis le 30 sept. » */
  change: string | null
  /** The change's sign. */
  tone: number
}) {
  const theme = useTheme()
  const ink = stale ? theme.amber : theme.muted
  return (
    <View
      accessible
      style={{
        gap: 6,
        marginTop: -6,
        paddingHorizontal: 5,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
      }}
    >
      {stale && (
        <ClockAlert
          size={18}
          color={ink}
          accessibilityLabel="À mettre à jour"
        />
      )}
      <T size={16.5} weight={stale ? 600 : 400} color={ink}>
        au {day}
      </T>
      {change !== null && (
        <T
          size={16.5}
          tabular
          color={tone > 0 ? theme.good : tone < 0 ? theme.bad : theme.muted}
        >
          {change}
        </T>
      )}
    </View>
  )
}

/** « Plus d’informations »; nothing for an archived account without a balance. */
function BalanceMore({
  account,
  count,
  source,
}: {
  account: AccountDto
  /** Balances typed, undefined until they are read. */
  count: number | undefined
  source?: ReactNode
}) {
  const writable = account.archivedAt === null
  if (!writable && !count) return null
  return (
    <MoreSection>
      <SplitKeyRow accountId={account.id} writable={writable} />
      {source}
      <ValuesRow account={account} count={count} />
    </MoreSection>
  )
}

/**
 * A « Solde seul » account (#775): followed by the balances typed by hand,
 * no import. Its balance, its day (amber with a clock once it is due), the
 * change since the balance before, then the typed balances as a curve a
 * finger reads once there are two.
 */
export function BalanceOnlyPage({
  account,
  today,
  source,
}: {
  account: AccountDto
  today: string
  /** Its row « Source » (#1524), in « Plus d’informations ». */
  source?: ReactNode
}) {
  const performance = useQuery(performanceQuery(account.id))
  const [active, setActive] = useState<number | null>(null)
  const year = today.slice(0, 4)
  const snapshots = performance.data?.snapshots ?? []
  const stale = balanceDue(account, today)
  const change = stale ? null : changeSincePrevious(snapshots)
  const touched = active === null ? undefined : snapshots.at(active)
  const day = touched?.date ?? account.balanceDate
  const shown = touched?.valueCents ?? account.balanceCents
  const writable = account.archivedAt === null
  return (
    <>
      {writable && (
        <HeadMain
          icon={Pencil}
          label={
            account.balanceCents === null
              ? 'Indiquer le solde'
              : 'Mettre à jour le solde'
          }
          onPress={() => openValue(account.id)}
        />
      )}
      <View style={{ gap: 14 }}>
        <BigFigure
          label="Solde"
          value={shown === null ? '—' : formatWholeEuros(shown)}
        >
          {day !== null && (
            <BalanceDay
              day={formatShortDay(day, year)}
              stale={stale && !touched}
              change={
                change && !touched
                  ? `${signed(change.cents)} depuis le ${formatShortDay(change.since, year)}`
                  : null
              }
              tone={Math.sign(change?.cents ?? 0)}
            />
          )}
        </BigFigure>
        {snapshots.length >= 2 && (
          <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
            <TouchCurve
              label="Solde du compte à chaque mise à jour"
              points={snapshots.map((snapshot) => ({
                cents: snapshot.valueCents,
                label: `Au ${formatShortDay(snapshot.date, year)}`,
              }))}
              active={active}
              onActive={setActive}
            />
          </Card>
        )}
      </View>
      <SavingsInterest account={account} writable={writable} today={today} />
      <AccountEnvelopes accountId={account.id} writable={writable} />
      <BalanceMore
        account={account}
        count={performance.data?.snapshots.length}
        source={source}
      />
    </>
  )
}
