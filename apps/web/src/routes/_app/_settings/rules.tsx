import { createFileRoute } from '@tanstack/react-router'
import { RulesPage } from '#/components/rules'

export const Route = createFileRoute('/_app/_settings/rules')({
  head: () => ({ meta: [{ title: 'Règles · Capi' }] }),
  component: RulesPage,
})
