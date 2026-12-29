import { createFileRoute } from '@tanstack/react-router'
import { HomePage } from '../../pages/HomePage'

export const Route = createFileRoute('/_admin/dashboard/')({
  head: () => ({ meta: [{ title: 'Accueil · Capi Admin' }] }),
  component: HomePage,
})
