import { currentDay } from '@capi/shared/calendar'
import { pendingStatus, question, whenText } from '@capi/shared/crypto-pending'
import type { PendingType } from '@capi/shared/crypto-pending'
import {
  movementsSummary,
  unlinkedCount,
} from '@capi/shared/investment-movements'
import { plural } from '@capi/shared/plural'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  ListChecks,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { CryptoPendingItemDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { openMovements, openPending } from './open'
import { movementsQuery, pendingQuery } from './queries'

const PENDING_ICONS: Record<PendingType, LucideIcon> = {
  departure: ArrowUpRight,
  arrival: ArrowDownLeft,
  opening: CircleHelp,
}

/** One question, whole: wrapped, never cut on a phone. */
function Question({
  item,
  onPress,
}: {
  item: CryptoPendingItemDto
  /** Without it the account is archived: the question only shows. */
  onPress?: () => void
}) {
  const theme = useTheme()
  const body = (
    <>
      <Disc icon={PENDING_ICONS[item.type]} color={theme.amber} />
      <View style={{ flex: 1, gap: 1 }}>
        <T size={17.5} weight={600}>
          {question(item)}
        </T>
        <T size={15.5} color={theme.muted}>
          {whenText(item)}
        </T>
      </View>
      {onPress && <ChevronRight size={20} color={theme.muted} />}
    </>
  )
  const layout = {
    minHeight: 64,
    gap: 13,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  return onPress ? (
    <Press sink={0.98} onPress={onPress} style={layout}>
      {body}
    </Press>
  ) : (
    <View accessible style={layout}>
      {body}
    </View>
  )
}

/**
 * « À préciser » (#373): the coins that arrived from, or left for,
 * somewhere the app can't see, one question each; a tap opens its answers.
 * The answers already given are one row, a way to take one back. Absent
 * with nothing to say.
 */
export function Pending({
  accountId,
  writable,
}: {
  accountId: string
  writable: boolean
}) {
  const theme = useTheme()
  const pending = useQuery(pendingQuery(accountId))
  const data = pending.data
  if (!data || (data.items.length === 0 && data.answered.length === 0))
    return null
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>À préciser</SectionTitle>
      <T size={16} color={theme.muted} style={{ paddingHorizontal: 5 }}>
        {pendingStatus(data.items.length)}
      </T>
      <Card style={{ paddingVertical: 4 }}>
        {data.items.map((item) => (
          <Question
            key={item.movementId}
            item={item}
            onPress={
              writable
                ? () => openPending(accountId, item.movementId)
                : undefined
            }
          />
        ))}
        {data.answered.length > 0 && (
          <Row
            leading={<Disc icon={ListChecks} color={theme.primary} />}
            title="Réponses données"
            subtitle={plural(data.answered.length, 'réponse')}
            onPress={() => openPending(accountId)}
          />
        )}
      </Card>
    </View>
  )
}

/**
 * « Plus d’informations » (#447): where the account's money and coins came
 * from and went, in amber while a movement waits for its account. Absent
 * while there is none.
 */
export function MoreInformation({ accountId }: { accountId: string }) {
  const theme = useTheme()
  const movements = useQuery(movementsQuery(accountId))
  const items = movements.data?.items ?? []
  if (items.length === 0) return null
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Plus d’informations</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Row
          leading={
            <Disc
              icon={ArrowLeftRight}
              color={unlinkedCount(items) > 0 ? theme.amber : theme.primary}
            />
          }
          title="Mouvements"
          subtitle={movementsSummary(items, currentDay().slice(0, 4))}
          onPress={() => openMovements(accountId)}
        />
      </Card>
    </View>
  )
}
