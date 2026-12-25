import { formatListDay, monthWord } from '@capi/shared/calendar'
import { keptSince } from '@capi/shared/offline-figures'
import { groupByDay } from '@capi/shared/transaction-changes'
import { ArrowRightLeft, CircleHelp, Split } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import type { KeptLists } from '#/lib/offline/phone'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { Pending } from './Pending'

type Figures = NonNullable<KeptLists['figures']>
type Operation = Figures['operations'][number]

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * « Opérations » without a network (#1353): what waits, then the month's
 * operations as they were last read, read only.
 */
export function OfflineOperations({
  figures,
  beside,
}: {
  figures: Figures | undefined
  /** The crossed-out cloud, beside the eye. */
  beside: ReactNode
}) {
  const theme = useTheme()
  const operations = figures?.operations ?? []
  return (
    <>
      <PageHeader
        title="Opérations"
        icon={ArrowRightLeft}
        subtitle={
          figures &&
          `${capital(monthWord(figures.month))} ${keptSince(figures.at)}`
        }
        beside={beside}
      />
      <Pending />
      {operations.length === 0 ? (
        <EmptyState icon={ArrowRightLeft} title="Aucune opération ce mois" />
      ) : (
        <View style={{ gap: 18 }}>
          {groupByDay(operations).map((group) => (
            <View key={group.date}>
              <T
                size={16}
                weight={600}
                color={theme.muted}
                accessibilityRole="header"
                numberOfLines={1}
                style={{ paddingHorizontal: 10, paddingBottom: 8 }}
              >
                {formatListDay(group.date, false)}
              </T>
              <Card style={{ paddingVertical: 4 }}>
                {group.items.map((item) => (
                  <OperationLine key={item.id} item={item} />
                ))}
              </Card>
            </View>
          ))}
        </View>
      )}
    </>
  )
}

function OperationLine({ item }: { item: Operation }) {
  const theme = useTheme()
  const { category } = item
  const icon = category ? categoryIcon(category.icon) : CircleHelp
  return (
    <Row
      leading={
        <Disc
          size={44}
          icon={item.split ? Split : icon}
          color={item.split ? theme.primary : (category?.color ?? null)}
        />
      }
      title={item.label}
      subtitle={item.split ? 'Répartie' : (category?.name ?? 'Sans catégorie')}
      amount={
        <Amount
          cents={item.amountCents}
          tone={item.kind === 'transfer' ? 'muted' : 'auto'}
        />
      }
    />
  )
}
