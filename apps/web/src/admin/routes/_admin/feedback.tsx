import { createFileRoute } from '@tanstack/react-router'
import { FeedbackPage } from '../../feedback/FeedbackPage'

export const Route = createFileRoute('/_admin/feedback')({
  head: () => ({ meta: [{ title: 'Retours · Capi Admin' }] }),
  component: FeedbackPage,
})
