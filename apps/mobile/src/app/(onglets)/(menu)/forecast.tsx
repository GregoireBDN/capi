import { useQuery } from '@tanstack/react-query'
import { FileUp, Repeat, TrendingUp } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { Days } from '#/forecast/Days'
import { Hero } from '#/forecast/Hero'
import { Items } from '#/forecast/Items'
import { BelowThreshold, Stale } from '#/forecast/Notices'
import { forecastQuery } from '#/forecast/queries'
import { chosenAccounts, useForecastSettings } from '#/forecast/settings'
import { Loading } from '#/home/Quiet'
import { forecastSpan } from '@capi/shared/forecast'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { openPage } from '#/review/open'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'

/**
 * « Prévision fin de mois »: the balance of the chosen accounts, the
 * confirmed subscriptions still expected this month and, when asked, the
 * usual day-to-day spending, projected day by day until the month's end.
 * The projection is the API's: it starts the day after the last statement,
 * never from today. The days it covers are under the title, as on the web
 * (#1551).
 */
function Forecast() {
  const theme = useTheme()
  const settings = useForecastSettings()
  const accounts = useQuery(accountsQuery)
  const forecast = useQuery(
    forecastQuery({
      ...settings,
      accountIds: chosenAccounts(settings.accountIds, accounts.data),
    }),
  )
  const [active, setActive] = useState<number | null>(null)
  const { data } = forecast
  return (
    <Screen>
      <PageHeader
        title="Prévision"
        subtitle={data ? forecastSpan(data) : undefined}
        icon={TrendingUp}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {!data &&
        (forecast.isError ? (
          <LoadError
            error={forecast.error}
            busy={forecast.isFetching}
            onRetry={() => void forecast.refetch()}
          />
        ) : (
          <View accessibilityLabel="Chargement" style={{ gap: 11 }}>
            <Loading />
            <Loading />
          </View>
        ))}
      {data && (data.accounts.length === 0 || data.points.length === 0) && (
        <EmptyState icon={FileUp} title="Aucun compte courant">
          <Button
            icon={FileUp}
            label="Importer un relevé"
            onPress={() => openPage('/import')}
          />
        </EmptyState>
      )}
      {data && data.accounts.length > 0 && data.points.length > 0 && (
        <>
          <Stale forecast={data} />
          <BelowThreshold forecast={data} />
          <Hero forecast={data} active={active} />
          <Days forecast={data} active={active} onActive={setActive} />
          {data.recurringItemCount === 0 && (
            <EmptyState
              icon={Repeat}
              color={theme.chart7}
              title="Aucun abonnement confirmé"
            >
              <Button
                label="Confirmer mes abonnements"
                onPress={() => openPage('/subscriptions')}
              />
            </EmptyState>
          )}
          {(data.recurringItemCount > 0 || data.estimate) && (
            <Items forecast={data} />
          )}
        </>
      )}
    </Screen>
  )
}

export default function ForecastRoute() {
  return (
    <Gated path="/forecast">
      <Forecast />
    </Gated>
  )
}
