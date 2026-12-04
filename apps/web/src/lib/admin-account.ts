import type { UserDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'

/**
 * The admin account (#704) manages the users and holds no money (a
 * database rule): its pages are Réglages › Utilisateurs, its own account and
 * security, nothing else. Every other page sends it to Utilisateurs.
 */
export function isAdminAccount(user: Pick<UserDto, 'role'>): boolean {
  return user.role === 'admin'
}

/** The pages an admin account opens; the first is its home. */
export const ADMIN_PAGES: readonly string[] = [
  ROUTES.settingsUsers,
  ROUTES.settings,
  ROUTES.settingsAccount,
  ROUTES.settingsSecurity,
]

/** Whether the admin account may stay on `pathname`. */
export function isAdminPage(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return ADMIN_PAGES.includes(path)
}

/** Where the logo and the sign-in lead: Utilisateurs for the admin. */
export function homeFor(user: Pick<UserDto, 'role'>) {
  return isAdminAccount(user) ? ROUTES.settingsUsers : ROUTES.dashboard
}
