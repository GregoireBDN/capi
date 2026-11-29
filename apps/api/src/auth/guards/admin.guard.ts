import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'

/**
 * Admin routes (#546, #560): after `JwtGuard`, lets through an admin only.
 * Anyone else gets 404, as if the route did not exist. Being admin gives no
 * access to anyone's data (ADR 0009): these routes read the identity tables.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly db: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<FastifyRequest>()
    const userId = req.user?.sub
    if (!userId) throw new NotFoundException()
    const [admin] = await this.db.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.id, userId),
          eq(usersTable.role, 'admin'),
          eq(usersTable.status, 'active'),
        ),
      )
    if (!admin) throw new NotFoundException()
    return true
  }
}
