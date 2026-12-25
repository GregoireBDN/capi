import { isProjectedAccount } from '@capi/shared/forecast'
import { useQuery } from '@tanstack/react-query'
import { PanelPage } from '#/budget/PanelPage'
import { forecastQuery } from '#/forecast/queries'
import { chosenAccounts, useForecastSettings } from '#/forecast/settings'
import { SettingsPage } from '#/forecast/SettingsPage'
import { accountsQuery } from '#/lib/queries'
import { Sheet } from '#/ui/Sheet'

/**
 * « Réglages » of the forecast, a half panel behind the blue card's gear
 * (the owner's « C · Roue sur la carte bleue », 2026-12-18).
 */
export default function ForecastSettingsPanel() {
  const settings = useForecastSettings()
  const accounts = useQuery(accountsQuery)
  const choices = (accounts.data ?? []).filter(isProjectedAccount)
  const accountIds = chosenAccounts(settings.accountIds, accounts.data)
  const forecast = useQuery(forecastQuery({ ...settings, accountIds }))
  return (
    <Sheet>
      <PanelPage title="Réglages" foot={30}>
        <SettingsPage
          accounts={choices}
          selectedIds={
            accountIds ?? forecast.data?.accounts.map(({ id }) => id) ?? []
          }
          settings={settings}
        />
      </PanelPage>
    </Sheet>
  )
}
