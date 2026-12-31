import { createFileRoute } from '@tanstack/react-router'
import { MenuPage } from '#/components/app-nav'

export const Route = createFileRoute('/_app/menu')({
  head: () => ({ meta: [{ title: 'Menu · Capi' }] }),
  component: MenuPage,
})
