import { createFileRoute } from '@tanstack/react-router'
import { YearAheadPage } from '#/components/year-ahead'

export const Route = createFileRoute('/_app/subscriptions/year')({
  head: () => ({ meta: [{ title: 'L’année qui vient · Capi' }] }),
  component: YearAheadPage,
})
