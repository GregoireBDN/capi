import {
  formatCalendarDate,
  formatCents,
  formatWholeEuros,
} from '@capi/shared/money'
import { fiveYearsOn, PEA_CEILING_CENTS } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Coins, Gauge, Hourglass } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { DayRow } from '#/accounts/editor/DayRow'
import { updateAccount } from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { toast, toastFailed } from '#/ui/Toast'
import { FactRow } from './FactRow'
import { afterInvestmentChanged, dividendsQuery } from './queries'

/**
 * A PEA's own facts (ADR 0006 § 7), rows of its summary card (#1340): what
 * the ceiling still takes, the 5-year date, and its opening day. The opening day's line opens the calendar itself (#1281):
 * a day picked is saved at once.
 */
export function PeaFacts({
  account,
  investedCents,
  today,
}: {
  account: AccountDto
  /** The account's invested amount, or null when unknown. */
  investedCents: number | null
  today: string
}) {
  const theme = useTheme()
  // The day just picked shows before the account is read again.
  const [picked, setPicked] = useState<string | null>(null)
  const opened = picked ?? account.openedOn
  const mark = opened ? fiveYearsOn(opened) : null
  const writable = account.archivedAt === null
  async function save(openedOn: string | null) {
    setPicked(openedOn)
    try {
      const saved = await updateAccount(account.id, { openedOn })
      haptic.done()
      toast({
        text: saved.openedOn
          ? `Ouvert le ${formatCalendarDate(saved.openedOn)}`
          : 'Date d’ouverture retirée',
      })
      void afterInvestmentChanged()
    } catch (failure) {
      haptic.refused()
      setPicked(null)
      toastFailed(saveFailure(failure))
    }
  }
  return (
    <>
      {investedCents !== null && (
        <FactRow
          icon={Gauge}
          color={theme.chart1}
          label="Plafond"
          value={
            investedCents >= PEA_CEILING_CENTS
              ? 'atteint'
              : `reste ${formatWholeEuros(PEA_CEILING_CENTS - investedCents)}`
          }
        />
      )}
      {mark && (
        <FactRow
          icon={Hourglass}
          color={theme.chart6}
          label="5 ans"
          value={formatCalendarDate(mark)}
        />
      )}
      {(writable || opened) && (
        <View pointerEvents={writable ? 'auto' : 'none'}>
          <DayRow
            icon={CalendarDays}
            color={theme.chart3}
            label="Ouvert le"
            value={opened ?? ''}
            none="À indiquer"
            today={today}
            until={today}
            onChange={(day) => void save(day)}
            onClear={() => void save(null)}
          />
        </View>
      )}
    </>
  )
}

/**
 * The dividends of the last twelve months (#414), a row of the summary card
 * (#1340): always on a compte-titres, on a PEA once it has some (#1658).
 * Information only: no tax is computed.
 */
export function DividendsFact({
  accountId,
  quiet = false,
}: {
  accountId: string
  /** Absent rather than « Aucun ». */
  quiet?: boolean
}) {
  const theme = useTheme()
  const dividends = useQuery(dividendsQuery(accountId))
  const data = dividends.data
  if (!data || (quiet && data.dividends.length === 0)) return null
  const some = data.last12MonthsCents > 0
  return (
    <FactRow
      icon={Coins}
      color={theme.chart4}
      label="Dividendes"
      value={some ? `${formatCents(data.last12MonthsCents)} sur 1 an` : 'Aucun'}
      quiet={!some}
    />
  )
}
