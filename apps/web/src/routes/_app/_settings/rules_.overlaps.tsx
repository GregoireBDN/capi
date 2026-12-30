import { createFileRoute } from '@tanstack/react-router'
import { RuleOverlapsPage } from '#/components/rules'

export const Route = createFileRoute('/_app/_settings/rules_/overlaps')({
  head: () => ({ meta: [{ title: 'À départager · Capi' }] }),
  component: RuleOverlapsPage,
})
