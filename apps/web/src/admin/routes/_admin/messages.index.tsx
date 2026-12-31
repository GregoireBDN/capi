import { createFileRoute } from '@tanstack/react-router'
import { MessagesPage } from '../../messages/MessagesPage'

export const Route = createFileRoute('/_admin/messages/')({
  head: () => ({ meta: [{ title: 'Messages · Capi Admin' }] }),
  component: MessagesPage,
})
