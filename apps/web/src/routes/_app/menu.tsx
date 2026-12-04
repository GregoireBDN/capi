import { createFileRoute } from '@tanstack/react-router'
import { MenuPage } from '#/components/app-shell/MenuPage'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/menu')({
  head: () => ({ meta: [{ title: 'Menu · Capi' }] }),
  component: MenuRoute,
})

function MenuRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  return <MenuPage user={user ?? guardUser} />
}
