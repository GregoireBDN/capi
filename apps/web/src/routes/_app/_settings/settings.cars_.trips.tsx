import { createFileRoute } from '@tanstack/react-router'
import { RouteIcon } from 'lucide-react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { CarTrips } from '#/components/fuel'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/cars_/trips')({
  head: () => ({ meta: [{ title: 'Trajets habituels · Capi' }] }),
  component: TripsRoute,
})

/** Réglages › Voitures › Trajets habituels (« Au km », #964). */
function TripsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Trajets habituels"
        back={{ label: 'Voitures', to: ROUTES.settingsCars }}
        leading={<PageTile icon={<RouteIcon />} back />}
      />
      <CarTrips />
    </div>
  )
}
