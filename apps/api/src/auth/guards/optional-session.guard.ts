import {
  type ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { JwtGuard } from '#/auth/guards/jwt.guard'

/**
 * For a public route that also wants to know who is signed in, when someone
 * is (#1747, the link that verifies an address): the same checks as
 * `JwtGuard`, but a request it would refuse goes on as nobody's instead of
 * being answered 401 or 403. The handler reads `request.user`, absent then.
 */
@Injectable()
export class OptionalSessionGuard extends JwtGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context)
    } catch (error) {
      if (!(error instanceof HttpException)) throw error
      const request = context.switchToHttp().getRequest<FastifyRequest>()
      request.user = undefined
      request.accessToken = undefined
      return true
    }
  }
}
