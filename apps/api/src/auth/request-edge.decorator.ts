import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { env } from '#/config/env'
import { type Edge, readEdge } from '#/common/http/edge'

/** The edge the request came through (`X-Capi-Edge`, #568; `edge.ts`). */
export function requestEdge(request: Pick<FastifyRequest, 'headers'>): Edge {
  return readEdge(request.headers, env.EDGE_HEADER_REQUIRED)
}

/** Handler parameter: the request's edge (`public` or `tailnet`). */
export const RequestEdge = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Edge =>
    requestEdge(ctx.switchToHttp().getRequest<FastifyRequest>()),
)
