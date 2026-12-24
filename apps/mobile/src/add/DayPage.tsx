import { Check, ChevronRight, UserRound } from 'lucide-react-native'
import { ScrollView, View } from 'react-native'
import { accountTitleOf } from '@capi/shared/manual-entry'
import type { Person } from '@capi/shared/shares'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import type { AccountDto } from '#/api/types.gen'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { CardGauge } from './CardGauge'
import type { Draft } from './draft'
import type { Entry } from './entry'
import { PersonDisc } from '#/owed/PersonDisc'
import { Recap } from './Recap'
import { WeekCard } from './WeekCard'

const TITLE = { paddingLeft: 6, marginBottom: -8 }

/** « Quelqu’un d’autre »: who paid, when it was not the owner (#398). */
function PayerRow({
  payer,
  onOpen,
}: {
  payer: Person | null
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={
        payer ? `${payer.name} a payé, changer` : 'Quelqu’un d’autre a payé'
      }
      onPress={() => {
        haptic.open()
        onOpen()
      }}
      style={{
        minHeight: 54,
        borderRadius: radii.control,
        paddingHorizontal: 11,
        paddingVertical: 8,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: payer
          ? pale(theme.primary, theme.card, theme)
          : 'transparent',
      }}
    >
      {payer ? (
        <PersonDisc name={payer.name} />
      ) : (
        <Disc icon={UserRound} color={theme.chart1} />
      )}
      <View style={{ flex: 1 }}>
        <T size={18} weight={payer ? 600 : 400} numberOfLines={1}>
          {payer ? payer.name : 'Quelqu’un d’autre'}
        </T>
        {payer && (
          <T size={15.5} color={theme.muted} numberOfLines={1}>
            Je lui dois ma part
          </T>
        )}
      </View>
      {payer ? (
        <Check size={22} color={theme.primary} strokeWidth={3} />
      ) : (
        <ChevronRight size={20} color={theme.muted} />
      )}
    </Press>
  )
}

export function DayPage({
  draft,
  entry,
  today,
  tried,
  onChange,
  onPayer,
}: {
  draft: Draft
  entry: Entry
  today: string
  /** « › » was pressed: what lacks is said. */
  tried: boolean
  onChange: (change: Partial<Draft>) => void
  /** Opens « Qui a payé ? ». */
  onPayer: () => void
}) {
  const theme = useTheme()
  const rows = (accounts: AccountDto[]) =>
    accounts.map(({ id, name, type, balanceCents }) => {
      const { icon, tone } = ACCOUNT_ICONS[type]
      return {
        value: id,
        label: name,
        icon,
        color: theme[tone],
        cents: balanceCents,
      }
    })
  const { payer, canShare, transfer, limit } = entry
  const payerRow = canShare && <PayerRow payer={payer} onOpen={onPayer} />
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 18,
        paddingTop: 34,
        paddingBottom: 130,
        gap: 16,
      }}
    >
      <Recap draft={draft} entry={entry} />
      <WeekCard
        value={draft.date}
        today={today}
        onChange={(date) => onChange({ date })}
      />
      <T size={16} weight={600} style={TITLE}>
        {accountTitleOf(draft.kind, { canShare, transferAdd: transfer })}
      </T>
      <Card style={{ padding: 7, gap: 3 }}>
        {/* Chosen, first: seen without scrolling (#1270). */}
        {payer && payerRow}
        <ChoiceRows
          value={payer ? null : (entry.account?.id ?? null)}
          onChange={(accountId) => onChange({ accountId, payer: null })}
          options={rows(entry.accountChoices)}
        />
        {!payer && payerRow}
      </Card>
      {entry.accountChoices.length === 0 && !canShare && (
        <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
          Ajoute d’abord un compte courant
        </T>
      )}
      {limit && (
        <CardGauge
          limit={limit}
          cents={entry.cents}
          day={draft.date}
          today={today}
        />
      )}
      {transfer && (
        <>
          <T size={16} weight={600} style={TITLE}>
            Vers
          </T>
          {tried && !entry.toAccount && (
            <T
              size={16}
              weight={500}
              color={theme.destructive}
              accessibilityRole="alert"
              style={{ textAlign: 'center' }}
            >
              Choisis le compte qui reçoit
            </T>
          )}
          <Card style={{ padding: 7 }}>
            <ChoiceRows
              value={entry.toAccount?.id ?? null}
              onChange={(toAccountId) => onChange({ toAccountId })}
              options={rows(entry.toChoices)}
            />
          </Card>
        </>
      )}
    </ScrollView>
  )
}
