import type { UserDto } from '#/api'

/**
 * Whether the testers' notice opens before an import (#670): for a user who
 * is not the admin, has never said « J'ai compris » (kept on the server, so
 * once on every device) and has no import yet. Unknown imports (loading or
 * failed) never open it.
 */
export function offersFirstImportNotice(
  user: Pick<UserDto, 'role' | 'privacyNoticeSeenAt'> | null,
  importCount: number | undefined,
): boolean {
  if (!user || user.role === 'admin') return false
  if (user.privacyNoticeSeenAt) return false
  return importCount === 0
}
