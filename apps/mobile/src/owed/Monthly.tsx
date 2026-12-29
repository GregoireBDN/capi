import { monthDayLabel } from '@capi/shared/monthly-charges'
import { Calendar, CalendarClock, Check, Hourglass } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Alert, Platform, View } from 'react-native'
import type {
  ContactSharedItemDto,
  ExpectedRepaymentDto,
} from '#/api/types.gen'
import { openPage } from './open'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { shortCents } from './format'
import { stopContactCharge } from './queries'

const HEIGHT = 56

/** Green: they pay it back; orange: the owner owes or passes it on. */
const toneOf = (cents: number, theme: Theme) =>
  cents > 0 ? theme.good : cents < 0 ? theme.amber : theme.muted

const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${shortCents(Math.abs(cents))}`

/** This month's charge of each recurring item, not booked yet. */
type Due = Map<string, ExpectedRepaymentDto>

/**
 * The recurring charges shared with someone, on their page (the owner's mix
 * of « A · Lignes » and « B · Pastilles », 2026-12-11): one pill per charge
 * with its monogram, its name and their part per month, green when they pay
 * it back, orange when the owner owes his part of a charge they pay every
 * month (#1027) or passes on a shared income (#950). The net per month
 * beside the title; when it goes both ways, the two sides apart, each with
 * its own sum. A tap opens Abonnements, where the share is changed; on a
 * charge they pay, it offers to stop it. This month's charge not booked yet
 * shows its day, or « ✓ » once paid ahead.
 */
export function Monthly({
  name,
  items,
  expected,
}: {
  name: string
  items: ContactSharedItemDto[]
  expected: readonly ExpectedRepaymentDto[]
}) {
  const theme = useTheme()
  const due: Due = new Map(
    expected
      .filter((item) => item.receivableId === null)
      .map((item) => [item.recurringItemId, item]),
  )
  const owed = items.filter((item) => item.direction === 'debit')
  const owe = items.filter((item) => item.direction === 'credit')
  const total = (list: ContactSharedItemDto[]) =>
    list.reduce((sum, item) => sum + item.monthlyCents, 0)
  const net = total(owed) - total(owe)
  const pills = (list: ContactSharedItemDto[]) => (
    <View style={{ gap: 10 }}>
      {list.map((item) => (
        <Pill
          key={item.recurringItemId ?? item.contactChargeId}
          item={item}
          due={item.recurringItemId ? due.get(item.recurringItemId) : undefined}
        />
      ))}
    </View>
  )
  return (
    <View style={{ gap: 12 }}>
      <SectionTitle
        end={
          <T
            weight={700}
            tabular
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
            color={toneOf(net, theme)}
          >
            {signed(net)}
          </T>
        }
      >
        Chaque mois
      </SectionTitle>
      {owed.length > 0 && owe.length > 0 ? (
        <>
          <Side title={`${name} vous doit`} cents={total(owed)}>
            {pills(owed)}
          </Side>
          <Side title="Vous lui devez" cents={-total(owe)}>
            {pills(owe)}
          </Side>
        </>
      ) : (
        pills(items)
      )}
    </View>
  )
}

/** One side of the month, its sum at the end of its title. */
function Side({
  title,
  cents,
  children,
}: {
  title: string
  cents: number
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          gap: 12,
          paddingHorizontal: 10,
          flexDirection: 'row',
          alignItems: 'baseline',
        }}
      >
        <T
          size={16}
          weight={600}
          color={theme.muted}
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {title}
        </T>
        <T size={16} weight={600} tabular color={toneOf(cents, theme)}>
          {signed(cents)}
        </T>
      </View>
      {children}
    </View>
  )
}

/** What the pill says beside its amount: a small icon, a day. */
function badgeOf(
  item: ContactSharedItemDto,
  due: ExpectedRepaymentDto | undefined,
): { icon: LucideIcon; text: string; spoken: string; good?: boolean } | null {
  if (item.contactChargeId) {
    // Not started yet (#1036): an hourglass and its first day.
    if (item.startsOn)
      return {
        icon: Hourglass,
        text: shortDay(item.startsOn),
        spoken: `à partir du ${shortDay(item.startsOn)}`,
      }
    const day = item.dayOfMonth ?? 31
    return {
      icon: Calendar,
      text: day >= 31 ? 'fin' : String(day),
      spoken: `chaque mois ${monthDayLabel(day)}`,
    }
  }
  if (!due) return null
  if (due.receivedCents >= due.expectedCents)
    return { icon: Check, text: '', spoken: 'réglé d’avance', good: true }
  return {
    icon: CalendarClock,
    text: shortDay(due.date),
    spoken: `prévu le ${shortDay(due.date)}`,
  }
}

/** Asks before stopping a charge they pay every month (#1027). */
function askStop(item: ContactSharedItemDto, chargeId: string) {
  const stop = () =>
    void stopContactCharge(chargeId).then(
      () => {
        haptic.done()
        toast({ text: `Arrêté · ${item.name}` })
      },
      (error: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(error))
      },
    )
  haptic.key()
  // A browser has no such question: that build is for screenshots only.
  if (Platform.OS === 'web') return stop()
  Alert.alert(
    `Arrêter ${item.name} ?`,
    item.startsOn
      ? `Rien n’est encore noté : ${item.name} ne commencera pas.`
      : `Plus de ${shortCents(item.monthlyCents)} noté ${monthDayLabel(item.dayOfMonth ?? 31)} du mois. Ce qui est déjà noté reste.`,
    [
      { text: 'Garder', style: 'cancel' },
      { text: 'Arrêter', style: 'destructive', onPress: stop },
    ],
  )
}

function Pill({
  item,
  due,
}: {
  item: ContactSharedItemDto
  due: ExpectedRepaymentDto | undefined
}) {
  const theme = useTheme()
  const inbound = item.direction === 'debit'
  const badge = badgeOf(item, due)
  const chargeId = item.contactChargeId
  return (
    <Press
      sink={0.98}
      accessibilityLabel={[
        item.name,
        `${inbound ? 'vous doit' : 'vous lui devez'} ${shortCents(item.monthlyCents)}`,
        badge?.spoken,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={chargeId ? 'Arrêter' : 'Ouvre Abonnements'}
      onPress={() =>
        chargeId ? askStop(item, chargeId) : openPage('/subscriptions')
      }
      style={{
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        gap: 12,
        paddingLeft: 10,
        paddingRight: 18,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Disc monogram={item.name} color={item.categoryColor} />
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        {item.name}
      </T>
      {badge && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <badge.icon
            size={16}
            strokeWidth={badge.good ? 2.6 : 2}
            color={badge.good ? theme.good : theme.muted}
          />
          {badge.text !== '' && (
            <T
              size={15.5}
              color={theme.muted}
              tabular
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {badge.text}
            </T>
          )}
        </View>
      )}
      <T
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={inbound ? theme.good : theme.amber}
      >
        {shortCents(item.monthlyCents)}
      </T>
    </Press>
  )
}
