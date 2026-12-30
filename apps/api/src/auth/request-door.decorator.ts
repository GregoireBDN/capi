import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { env } from '#/config/env'
import { type Door, readDoor } from '#/common/http/door'

/** The door the request came through: its edge (#568) and its site (#1764). */
export function requestDoor(request: Pick<FastifyRequest, 'headers'>): Door {
  return readDoor(request.headers, env.EDGE_HEADER_REQUIRED)
}

/** Handler parameter: the request's {@link Door}. */
export const RequestDoor = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Door =>
    requestDoor(ctx.switchToHttp().getRequest<FastifyRequest>()),
)
