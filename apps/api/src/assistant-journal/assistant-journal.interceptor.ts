import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { mergeMap, type Observable } from 'rxjs'
import type { RequestAccessToken } from '#/auth'
import { AssistantJournalService } from './assistant-journal.service'
import { journalEntryOf } from './journal-routes'

/** `POST /api/transactions/manual`: the method and the route pattern. */
export function routeKey(request: FastifyRequest): string {
  return `${request.method} ${request.routeOptions?.url ?? ''}`
}

/**
 * Writes the journal entry of every successful write made with a token or a
 * connected app (#1058), once the handler answered, inside the request's
 * transaction (`OwnerScopeInterceptor` wraps this one): the write and its
 * entry are kept together or not at all. A session's writes leave none.
 */
@Injectable()
export class AssistantJournalInterceptor implements NestInterceptor {
  constructor(private readonly journal: AssistantJournalService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle()
    const request = context.switchToHttp().getRequest<FastifyRequest>()
    const access: RequestAccessToken | undefined = request.accessToken
    if (!access || !request.user) return next.handle()
    const route = routeKey(request)
    return next.handle().pipe(
      mergeMap(async (result: unknown) => {
        const entry = journalEntryOf(route, {
          params: (request.params ?? {}) as Record<string, string | undefined>,
          body: request.body,
          result,
        })
        if (entry) await this.journal.record(access, entry)
        return result
      }),
    )
  }
}
