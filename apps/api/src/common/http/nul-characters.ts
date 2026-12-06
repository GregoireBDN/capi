import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { ErrorResponse } from '../filters/all-exceptions.filter'

const NUL = '\u0000'

/**
 * The first place in `value` where a string (or an object key) holds a NUL
 * character, as a field path (`name`, `changes.note`, `items[2].label`), or
 * `undefined` when there is none. Walks the value with an explicit stack, so
 * the check itself can't overflow the call stack.
 */
export function findNulCharacter(
  value: unknown,
  root = '',
): string | undefined {
  const stack: Array<{ value: unknown; path: string }> = [{ value, path: root }]
  while (stack.length > 0) {
    const { value: current, path } = stack.pop()!
    if (typeof current === 'string') {
      if (current.includes(NUL)) return path || '(body)'
      continue
    }
    if (current === null || typeof current !== 'object') continue
    if (Array.isArray(current)) {
      current.forEach((child, index) =>
        stack.push({ value: child, path: `${path}[${index}]` }),
      )
      continue
    }
    for (const [key, child] of Object.entries(current)) {
      const childPath = path ? `${path}.${key}` : key
      if (key.includes(NUL)) return childPath.replaceAll(NUL, '\\0')
      stack.push({ value: child, path: childPath })
    }
  }
  return undefined
}

/**
 * Refuses a NUL character anywhere in a request's JSON body, query string or
 * path parameters with a 400 naming the field (#823). Postgres refuses `\0`
 * in `text` and `jsonb`, so such a value reached the database and came back
 * as a 500 (counted by the security alerts, #570); no field of the API ever
 * needs one. Runs as a Fastify `preValidation` hook, after parsing and before
 * the Nest handler; answers with the API's error envelope. Multipart uploads
 * are read later by their own parsers and are not concerned.
 */
export function registerNulCharacterCheck(fastify: FastifyInstance): void {
  fastify.addHook('preValidation', (request, reply, done) => {
    const field =
      findNulCharacter(request.body) ??
      findNulCharacter(request.query, 'query') ??
      findNulCharacter(request.params, 'params')
    if (field === undefined) return done()
    void reply.code(400).send(refused(request, field))
  })
}

function refused(request: FastifyRequest, field: string): ErrorResponse {
  return {
    statusCode: 400,
    error: 'Bad Request',
    message: [`${field} must not contain a NUL character`],
    requestId: String(request.id),
    timestamp: new Date().toISOString(),
    path: request.url,
  }
}
