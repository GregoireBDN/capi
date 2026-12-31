import { currentDay } from '@capi/shared/calendar'
import { debitDay, upcomingDebits } from '@capi/shared/dashboard'
import { formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { recurringQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { openEditor, openPage } from './open'
import { Loading, Quiet } from './Quiet'

const MOST = 5

/**
 * « Prélèvements »: what the confirmed debits expected in the next 7 or 30
 * days add up to, then each one with its category's icon and its day,
 * soonest first. A debit is always money out: no minus sign. Nothing
 * planned: no block at all.
 */
export function UpcomingSection({ widget }: { widget: DashboardWidgetDto }) {
  const theme = useTheme()
  const { data } = useQuery(recurringQuery)
  const today = currentDay()
  const days = widget.settings.upcomingDays ?? 7
  const open = () => openPage('/subscriptions')
  const title = (
    <SectionTitle onOpen={open}>{`Prélèvements · ${days} j`}</SectionTitle>
  )
  if (widget.accountIds?.length === 0 || !data)
    return (
      <View style={{ gap: 6 }}>
        {title}
        {data ? (
          <Quiet onChoose={() => openEditor(widget.type)}>Aucun compte</Quiet>
        ) : (
          <Loading />
        )}
      </View>
    )
  const debits = upcomingDebits(data, {
    today,
    days,
    accountIds: widget.accountIds,
  })
  if (debits.length === 0) return null
  const more = debits.length - MOST
  return (
    <View style={{ gap: 6 }}>
      {title}
      <BigFigure
        size="card"
        name="Prélèvements"
        value={formatWholeEuros(
          debits.reduce(
            (sum, item) => sum + Math.abs(item.typicalAmountCents),
            0,
          ),
        )}
      />
      <Card style={{ paddingVertical: 6, marginTop: 6 }}>
        {debits.slice(0, MOST).map((item) => (
          <Row
            key={item.id}
            leading={
              <Disc
                icon={categoryIcon(item.categoryId ? item.categoryIcon : null)}
                color={item.categoryId ? item.categoryColor : null}
              />
            }
            title={item.name}
            subtitle={debitDay(item.nextExpectedDate, today)}
            amount={formatWholeEuros(Math.abs(item.typicalAmountCents))}
            onPress={open}
          />
        ))}
        {more > 0 && (
          <T
            size={15.5}
            color={theme.muted}
            style={{ paddingHorizontal: 16, paddingBottom: 10 }}
          >
            {plural(more, 'autre')}
          </T>
        )}
      </Card>
    </View>
  )
}
