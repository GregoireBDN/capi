import { createFileRoute } from '@tanstack/react-router'
import { NewMessagePage } from '../../messages/NewMessagePage'

export const Route = createFileRoute('/_admin/messages/new')({
  head: () => ({ meta: [{ title: 'Nouveau message · Capi Admin' }] }),
  component: NewMessagePage,
})
