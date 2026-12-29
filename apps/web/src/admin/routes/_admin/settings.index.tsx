import { createFileRoute } from '@tanstack/react-router'
import { SettingsPage } from '../../pages/SettingsPage'

export const Route = createFileRoute('/_admin/settings/')({
  head: () => ({ meta: [{ title: 'Réglages · Capi Admin' }] }),
  component: SettingsPage,
})
