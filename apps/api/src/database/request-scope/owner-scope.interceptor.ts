import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  NotFoundException,
  SetMetadata,
} from '@nestjs/common'
import { and, eq, sql } from 'drizzle-orm'
import { Reflector } from '@nestjs/core'
import type { FastifyRequest } from 'fastify'
import { from, lastValueFrom, type Observable } from 'rxjs'
import { DatabaseService } from '#/database/database.service'
import { ownedTableOf } from './owned-params'
import { recordSecuritySignal } from '#/monitoring'
import { withTextKeys } from '#/common/encryption/user-text'
import { ensureSharedKeys, loadSharedKeys } from '#/database/shared-keys'
import {
  loadTextKeys,
  sweepUserText,
  resealDue,
  resealUserText,
  textSweepDue,
} from '#/database/text-sweep'
import '#/auth/request-user'
import type { ModuleId } from '@capi/shared/modules'
import { moduleIsOn, oneIsOpen } from '#/database/request-scope/module-switches'
import {
  OPEN_WHILE_ASSISTANT_OFF,
  REQUIRES_MODULE,
  REQUIRES_ONE_OPEN,
} from '#/database/request-scope/requires-module.decorator'

export const WITHOUT_OWNER_SCOPE = 'withoutOwnerScope'

/**
 * Identity routes (sign-in, sessions, passkeys, tokens, OAuth): they read
 * the identity tables only, outside the owner's transaction (ADR 0009 §1),
 * and some write on purpose before refusing (a passkey challenge used up).
 */
export const WithoutOwnerScope = () => SetMetadata(WITHOUT_OWNER_SCOPE, true)

/**
 * Every authenticated request runs in one transaction that reads and writes
 * as its user (ADR 0009, #557): `JwtGuard` has set `request.user`, and
 * `DatabaseService.asOwner` sets `app.user_id` for the transaction. A
 * failure rolls the whole request back. The request also holds its user's
 * text key when the session holds their data key (#746, `text-sweep.ts`),
 * and the first one to hold it moves their text under it.
 */
@Injectable()
export class OwnerScopeInterceptor implements NestInterceptor {
  constructor(
    private readonly database: DatabaseService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle()
    const request = context.switchToHttp().getRequest<FastifyRequest>()
    const owner = request.user?.sub
    if (
      !owner ||
      // Specs that replace the database with a double of `db` only.
      !(this.database instanceof DatabaseService) ||
      this.reflector.getAllAndOverride<boolean>(WITHOUT_OWNER_SCOPE, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return next.handle()
    }
    return from(
      this.database.asOwner(
        owner,
        async () => {
          await this.assertModuleOn(context, owner)
          await this.assertAssistantOn(context, request, owner)
          await this.assertOwnsPathRows(request, owner)
          // The user's own key for their labels, notes and names (#746).
          const keys = await loadTextKeys(this.database.db, owner, request)
          if (textSweepDue(keys)) await sweepUserText(this.database.db, keys)
          // What jobs wrote for the user while away (#749).
          if (resealDue(keys)) await resealUserText(this.database.db, keys)
          // The keys of their shared objects, made or handed on (#750).
          const copies = await loadSharedKeys(this.database.db, keys)
          await ensureSharedKeys(this.database.db, keys, copies)
          return withTextKeys(keys, () =>
            lastValueFrom(next.handle(), { defaultValue: undefined }),
          )
        },
        { requestKeys: true },
      ),
    )
  }

  /**
   * A route of a module the user switched off answers 404 (ADR 0013 § 5,
   * `@RequiresModule`, #980), like a row of someone else; so does one of
   * modules all closed to them (`@RequiresOneOpen`).
   */
  private async assertModuleOn(context: ExecutionContext, owner: string) {
    const places = [context.getHandler(), context.getClass()]
    const oneOf = this.reflector.getAllAndOverride<ModuleId[] | undefined>(
      REQUIRES_ONE_OPEN,
      places,
    )
    if (oneOf && !(await oneIsOpen(this.database.db, owner, oneOf))) {
      throw new NotFoundException()
    }
    const module = this.reflector.getAllAndOverride<ModuleId | undefined>(
      REQUIRES_MODULE,
      places,
    )
    if (!module) return
    if (!(await moduleIsOn(this.database.db, owner, module))) {
      throw new NotFoundException()
    }
  }

  /**
   * An AI assistant's connection (an OAuth token, the remote MCP) reads
   * nothing while the user has « Assistant IA » off (#1053): 404 like a
   * route of a module off, but for `@OpenWhileAssistantOff()`. Personal
   * access tokens (scripts) never depend on it.
   */
  private async assertAssistantOn(
    context: ExecutionContext,
    request: FastifyRequest,
    owner: string,
  ) {
    if (request.accessToken?.kind !== 'oauth') return
    const open = this.reflector.getAllAndOverride<boolean | undefined>(
      OPEN_WHILE_ASSISTANT_OFF,
      [context.getHandler(), context.getClass()],
    )
    if (open) return
    if (!(await moduleIsOn(this.database.db, owner, 'assistant'))) {
      throw new NotFoundException()
    }
  }

  /**
   * The second lock (ADR 0009, #558): every row a path names is the
   * caller's, checked on `user_id` against the signed-in user, not on the
   * policies, so a route answers 404 for someone else's id even if row-level
   * security were off. An id that is not a UUID is left to the route's pipe.
   */
  private async assertOwnsPathRows(request: FastifyRequest, owner: string) {
    const route = request.routeOptions?.url ?? ''
    const params = (request.params ?? {}) as Record<string, string>
    for (const [name, value] of Object.entries(params)) {
      if (!UUID.test(value)) continue
      const table = ownedTableOf(route, name)
      if (!table) continue
      const [row] = await this.database.db
        .select({ found: sql<number>`1` })
        .from(table)
        .where(and(eq(table.id, value), eq(table.userId, owner)))
        .limit(1)
      if (!row) {
        // Counted for the security alerts (#570): probing for others' ids.
        recordSecuritySignal('foreign_id')
        throw new NotFoundException()
      }
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
