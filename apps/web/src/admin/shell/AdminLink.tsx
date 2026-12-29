import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import type { AdminPath, TestersSearch } from '../paths'

/**
 * A link between the admin's pages. The router's types know Capi's own pages
 * only (`src/router.tsx` registers them), so these are checked against
 * `ADMIN_PATHS` instead.
 */
export function AdminLink({
  to,
  search,
  ...props
}: { to: AdminPath; search?: TestersSearch } & Omit<
  ComponentProps<'a'>,
  'href'
>) {
  return <Link {...props} to={to as '/'} search={search as never} />
}
