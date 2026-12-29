import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isAdminAccount } from '#/lib/admin-account'
import { requireUser } from '#/lib/auth-guard'
import { rememberCurrentUser } from '#/lib/current-user'
import { ADMIN_PATHS } from '../paths'
import { AdminShell } from '../shell/AdminShell'

/**
 * Every page of the admin's site: the admin account only (#1682). The API
 * answers its admin routes 404 to anyone else on its own.
 */
export const Route = createFileRoute('/_admin')({
  beforeLoad: async () => {
    const user = await requireUser()
    if (!isAdminAccount(user))
      throw redirect({ href: ADMIN_PATHS.refused, replace: true })
    return { user }
  },
  component: AdminLayout,
})

function AdminLayout() {
  const { user: guardUser } = Route.useRouteContext()
  useEffect(() => rememberCurrentUser(guardUser), [guardUser])
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  )
}
