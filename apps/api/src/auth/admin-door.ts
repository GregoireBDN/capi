import { UnauthorizedException } from '@nestjs/common'
import { and, eq, isNull } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { requestDoor } from '#/auth/request-door.decorator'
import type { Door } from '#/common/http/door'
import { env } from '#/config/env'
import type { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'

/**
 * Where the admin account is served (ADR 0010 §1, #568, #1764).
 *
 * - Never through the public edge.
 * - On its own site only (`ADMIN_APP_URL`, #1682), **once that site has served
 *   it**: the first session of the admin account the admin site carries is
 *   dated (`users.admin_site_opened_at`), and Capi refuses the account from
 *   then on. Until then it signs in on Capi as before: a server whose admin
 *   site is missing, or broken, never locks its owner out. Emptying
 *   `ADMIN_APP_URL` gives Capi back to it.
 *
 * An admin's access token is no sign-in: it keeps the edge's rule alone.
 */
type Db = DatabaseService['db']

interface AdminAccount {
  id: string
  adminSiteOpenedAt: Date | null
}

/**
 * Said only after the right credentials, with the admin site's address when
 * the server has one: the sign-in screens turn it into a key.
 */
export class AdminElsewhereException extends UnauthorizedException {
  constructor() {
    super({
      message: AUTH_ERRORS.ADMIN_TAILNET_ONLY,
      ...(env.ADMIN_APP_URL ? { link: env.ADMIN_APP_URL } : {}),
    })
  }
}

/** Whether the account has to go through the admin site from now on. */
const hasItsSite = (admin: Pick<AdminAccount, 'adminSiteOpenedAt'>) =>
  env.ADMIN_APP_URL !== undefined && admin.adminSiteOpenedAt !== null

function refuseSession(
  admin: Pick<AdminAccount, 'adminSiteOpenedAt'>,
  door: Door,
): void {
  if (door.edge === 'public' || (door.site !== 'admin' && hasItsSite(admin)))
    throw new AdminElsewhereException()
}

/** No session opened or renewed for the admin account at another door. */
export async function refuseAdminElsewhere(
  db: Db,
  userId: string,
  door: Door | undefined,
): Promise<void> {
  if (!door) return
  const [user] = await db
    .select({
      role: usersTable.role,
      adminSiteOpenedAt: usersTable.adminSiteOpenedAt,
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1)
  if (user?.role === 'admin') refuseSession(user, door)
}

/**
 * A request of the admin account, already authenticated: refused at another
 * door; the first session the admin site carries closes Capi to the account.
 */
export async function admitAdmin(
  db: Db,
  admin: AdminAccount,
  request: FastifyRequest,
): Promise<void> {
  const door = requestDoor(request)
  if (request.accessToken) {
    if (door.edge === 'public') throw new AdminElsewhereException()
    return
  }
  refuseSession(admin, door)
  if (door.site !== 'admin' || !env.ADMIN_APP_URL || admin.adminSiteOpenedAt)
    return
  await db
    .update(usersTable)
    .set({ adminSiteOpenedAt: new Date() })
    .where(
      and(eq(usersTable.id, admin.id), isNull(usersTable.adminSiteOpenedAt)),
    )
}
