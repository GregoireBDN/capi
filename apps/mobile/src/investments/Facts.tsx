import {
  formatCalendarDate,
  formatCents,
  formatWholeEuros,
} from '@capi/shared/money'
import {
  ceilingShare,
  fiveYearsOn,
  PEA_CEILING_CENTS,
  timeElapsed,
  timeLeftText,
} from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { DayRow } from '#/accounts/editor/DayRow'
import { updateAccount } from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { Fact, Words } from '#/crypto/AssetCard'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Meter } from '#/ui/Meter'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { afterInvestmentChanged, dividendsQuery } from './queries'

/** A name, its figure at the end, a bar, then a few words under it. */
function Gauge({
  label,
  value,
  share,
  barLabel,
  barText,
  note,
}: {
  label: string
  value: string
  share: number
  barLabel: string
  barText: string
  note: string
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <T size={16.5} color={theme.muted} style={{ flex: 1 }}>
          {label}
        </T>
        <T size={17} weight={600} tabular>
          {value}
        </T>
      </View>
      <Meter value={share} max={1} label={barLabel} valueText={barText} />
      <Words>{note}</Words>
    </View>
  )
}

/**
 * A PEA's own facts (ADR 0006 § 7), at the end of its summary (#413): what
 * was invested against the ceiling, and the 5-year date from its opening
 * day. The opening day's line opens the iPhone's calendar itself (#1281):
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
      toast({ text: saveFailure(failure) })
    }
  }
  return (
    <View style={{ gap: 12, paddingTop: 4 }}>
      {investedCents !== null && (
        <Gauge
          label={`Plafond ${formatWholeEuros(PEA_CEILING_CENTS)}`}
          value={formatWholeEuros(investedCents)}
          share={ceilingShare(investedCents)}
          barLabel="Investi sur le plafond"
          barText={`${Math.round(ceilingShare(investedCents) * 100)} % du plafond`}
          note={
            investedCents >= PEA_CEILING_CENTS
              ? 'Plafond atteint'
              : `Encore ${formatWholeEuros(PEA_CEILING_CENTS - investedCents)} possibles`
          }
        />
      )}
      {opened && mark && (
        <Gauge
          label="5 ans"
          value={formatCalendarDate(mark)}
          share={timeElapsed(opened, mark, today)}
          barLabel="Temps écoulé sur les 5 ans"
          barText={timeLeftText(today, mark)}
          note={timeLeftText(today, mark)}
        />
      )}
      {(writable || opened) && (
        <View
          style={{ borderRadius: 16, backgroundColor: theme.fill }}
          pointerEvents={writable ? 'auto' : 'none'}
        >
          <DayRow
            icon={CalendarDays}
            color={theme.primary}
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
    </View>
  )
}

/**
 * A compte-titres' own facts (#414), at the end of its summary: the
 * dividends of the last twelve months, and that its gains are taxed when
 * sold. Information only: no tax is computed.
 */
export function SecuritiesFacts({ accountId }: { accountId: string }) {
  const dividends = useQuery(dividendsQuery(accountId))
  const data = dividends.data
  return (
    <View style={{ gap: 8, paddingTop: 4 }}>
      {data && (
        <Fact
          label="Dividendes sur 12 mois"
          value={
            data.last12MonthsCents > 0
              ? formatCents(data.last12MonthsCents)
              : 'Aucun'
          }
        />
      )}
      <Words>Les plus-values ne sont imposées qu’à la vente.</Words>
    </View>
  )
}
