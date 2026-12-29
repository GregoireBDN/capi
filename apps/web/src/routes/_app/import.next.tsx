import { createFileRoute } from '@tanstack/react-router'
import { NextStepsPage } from '#/components/import'

export const Route = createFileRoute('/_app/import/next')({
  head: () => ({ meta: [{ title: 'La suite · Capi' }] }),
  component: NextStepsPage,
})
