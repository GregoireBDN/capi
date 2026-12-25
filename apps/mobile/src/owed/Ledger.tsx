import { formatMonth } from '@capi/shared/calendar'
import {
  ledgerEntries,
  ledgerMonths,
  ledgerTotal,
  sinceEven,
} from '@capi/shared/owed-ledger'
import type { LedgerEntry, LedgerFuelMonth } from '@capi/shared/owed-ledger'
import { isNewForMe } from '@capi/shared/owed-item'
import {
  Banknote,
  CalendarClock,
  Check,
  Fuel,
  HandCoins,
  HandHeart,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  PendingClaimDto,
  ReceivableDto,
} from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { shortCents, signedCents } from './format'
import { openFuel, openPart } from './open'

/** A flow of « Les comptes », with the API's own rows. */
type Entry = LedgerEntry<ReceivableDto, PendingClaimDto, ExpectedRepaymentDto>

/** Green: comes to the owner; orange: goes from the owner (#484). */
const toneOf = (cents: number, theme: Theme) =>
  cents > 0 ? theme.good : cents < 0 ? theme.amber : theme.muted

/**
 * « Les comptes » on a person's page (the owner's « D · Les comptes »,
 * 2026-12-11; on the page in E, #1179): every flow between them since they
 * were last even (once all is repaid the list starts again), signed, by
 * month with each month's sum, newest first; the sum beside the title is
 * what is left to settle (green they owe, orange he owes). Settled expenses
 * stay, marked ✓. This month's shared charges paid ahead are shown and not
 * counted. `fuelMonths`: the months of the fuel shared with them (#963),
 * one « Essence » row each that opens the month, pale while not shared out.
 */
export function Ledger({
  data,
  fuelMonths,
}: {
  data: ContactOwedDto
  /** None while « Essence » is off or nothing is shared with them. */
  fuelMonths?: readonly LedgerFuelMonth[]
}) {
  const theme = useTheme()
  const entries = sinceEven(ledgerEntries(data, fuelMonths))
  // A fuel row opens its month only where there is a share to read.
  const fuel = fuelMonths ? data.contact.id : null
  if (entries.length === 0) return null
  const total = ledgerTotal(entries)
  return (
    <View style={{ gap: 12 }}>
      <SectionTitle
        end={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {total === 0 && (
              <Check size={17} color={theme.muted} strokeWidth={2.6} />
            )}
            <T
              weight={700}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              color={toneOf(total, theme)}
            >
              {total === 0 ? shortCents(0) : signedCents(total)}
            </T>
          </View>
        }
      >
        Les comptes
      </SectionTitle>
      {ledgerMonths(entries).map((month) => (
        <View key={month.month} accessibilityLabel={formatMonth(month.month)}>
          <View
            style={{
              gap: 12,
              paddingHorizontal: 10,
              paddingBottom: 8,
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'space-between',
            }}
          >
            <T
              size={16}
              weight={600}
              color={theme.muted}
              accessibilityRole="header"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {formatMonth(month.month)}
            </T>
            <T size={16} weight={600} color={theme.muted} tabular>
              {signedCents(month.cents)}
            </T>
          </View>
          <Card style={{ borderRadius: radii.card, paddingVertical: 4 }}>
            {month.entries.map((entry) => (
              <EntryRow
                key={entry.key}
                entry={entry}
                name={data.contact.name}
                fuel={fuel}
              />
            ))}
          </Card>
        </View>
      ))}
    </View>
  )
}

const MARKS = {
  paid: { icon: Check, label: 'remboursé' },
  forgiven: { icon: HandHeart, label: 'abandonné' },
} as const

function EntryRow({
  entry,
  name,
  fuel,
}: {
  entry: Entry
  name: string
  /** The contact whose fuel months open, if any. */
  fuel: string | null
}) {
  const month = (of: string) => (fuel ? () => openFuel(fuel, of) : undefined)
  const theme = useTheme()
  const day = shortDay(entry.on)
  switch (entry.kind) {
    case 'expense': {
      const { item, settled } = entry
      return (
        <FlowRow
          disc={
            <Disc
              icon={categoryIcon(item.category?.icon ?? null)}
              color={item.category?.color ?? null}
            />
          }
          title={item.label}
          fresh={isNewForMe(item)}
          onPress={() => openPart({ contactId: item.contactId, id: item.id })}
          subtitle={day}
          mark={settled}
          cents={entry.cents}
        />
      )
    }
    case 'fuel':
      return (
        <FlowRow
          disc={<Disc icon={Fuel} color={theme.warning} />}
          title="Essence"
          subtitle={day}
          mark={entry.settled}
          cents={entry.cents}
          onPress={month(entry.month)}
        />
      )
    case 'fuelPending':
      return (
        <FlowRow
          disc={<Disc icon={Fuel} color={theme.warning} />}
          title="Essence"
          subtitle="En cours"
          cents={entry.cents}
          pale
          onPress={month(entry.month)}
        />
      )
    case 'pending':
      return (
        <FlowRow
          disc={<Disc icon={HandCoins} color={theme.muted} />}
          title={entry.claim.title}
          subtitle={`${day} · à relier`}
          cents={entry.cents}
          onPress={() =>
            openPart({
              contactId: entry.claim.contactId,
              claim: entry.claim.claimId,
            })
          }
        />
      )
    case 'transfer':
      return (
        <FlowRow
          disc={<Disc icon={Banknote} color={theme.primary} />}
          title="Virement"
          subtitle={`${day} · ${entry.cents < 0 ? 'de' : 'à'} ${name}`}
          cents={entry.cents}
        />
      )
    case 'forgiven':
      return (
        <FlowRow
          disc={<Disc icon={HandHeart} color={theme.muted} />}
          title="Abandonné"
          subtitle={day}
          cents={entry.cents}
        />
      )
    case 'expected': {
      const { expected } = entry
      const ahead = expected.receivedCents >= expected.expectedCents
      return (
        <FlowRow
          disc={
            expected.categoryIcon ? (
              <Disc
                icon={categoryIcon(expected.categoryIcon)}
                color={expected.categoryColor}
              />
            ) : (
              <Disc icon={CalendarClock} color={theme.good} />
            )
          }
          title={expected.name}
          subtitle={ahead ? 'Réglé d’avance' : `Prévu ${day}`}
          mark={ahead ? 'paid' : null}
          cents={entry.cents}
          pale={!ahead}
        />
      )
    }
  }
}

/**
 * One flow: its disc, its name, its day with how it was settled as a small
 * mark, its signed amount in its side's colour (muted while only expected).
 */
function FlowRow({
  disc,
  title,
  subtitle,
  mark = null,
  cents,
  fresh = false,
  pale = false,
  onPress,
}: {
  disc: ReactNode
  title: string
  subtitle: string
  mark?: keyof typeof MARKS | null
  cents: number
  /** Noted by the other, not answered yet: a dot. */
  fresh?: boolean
  pale?: boolean
  /** Opens its panel; a flow without one stays still. */
  onPress?: () => void
}) {
  const theme = useTheme()
  const Mark: LucideIcon | null = mark ? MARKS[mark].icon : null
  const amount = signedCents(cents)
  const spoken = [
    title,
    fresh ? 'nouveau' : null,
    subtitle,
    mark ? MARKS[mark].label : null,
    amount,
  ]
    .filter(Boolean)
    .join(', ')
  const body = (
    <>
      {disc}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T weight={500} numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </T>
          {fresh && (
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: theme.primary,
              }}
            />
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <T
            size={15.5}
            color={theme.muted}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {subtitle}
          </T>
          {Mark && (
            <Mark
              size={15}
              strokeWidth={2.4}
              color={mark === 'paid' ? theme.good : theme.muted}
            />
          )}
        </View>
      </View>
      <T
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={pale ? theme.muted : toneOf(cents, theme)}
        style={{ flexShrink: 0 }}
      >
        {amount}
      </T>
    </>
  )
  const layout: ViewStyle = {
    minHeight: 60,
    gap: 13,
    paddingVertical: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    opacity: pale ? 0.6 : 1,
  }
  return onPress ? (
    <Press
      sink={0.98}
      accessibilityLabel={spoken}
      onPress={onPress}
      style={layout}
    >
      {body}
    </Press>
  ) : (
    <View accessible accessibilityLabel={spoken} style={layout}>
      {body}
    </View>
  )
}
