import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell'
import { CarsSettings } from '#/components/fuel'

export const Route = createFileRoute('/_app/_settings/settings/cars')({
  head: () => ({ meta: [{ title: 'Voitures · Capi' }] }),
  component: CarsRoute,
})

/** Réglages › Voitures (#963): fuel shared with someone. */
function CarsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Voitures" />
      <CarsSettings />
    </div>
  )
}
