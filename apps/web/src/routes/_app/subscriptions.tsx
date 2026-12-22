import { useEffect, useState } from 'react'
import { YearProto } from '#/components/subscriptions/YearProto'
import { createFileRoute } from '@tanstack/react-router'
import { SubscriptionsPage } from '#/components/subscriptions/SubscriptionsPage'

export const Route = createFileRoute('/_app/subscriptions')({
  head: () => ({ meta: [{ title: 'Abonnements · Capi' }] }),
  component: Proto,
})

function Proto() {
  const [v, setV] = useState<string | null>(null)
  useEffect(() => setV(localStorage.getItem('proto')), [])
  return v && v !== 'entry' ? <YearProto v={v} /> : <SubscriptionsPage />
}
