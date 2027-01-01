import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ApiClient } from '../api/client.js'
import { createServer } from '../server.js'
import { tools } from '../tools/index.js'
import { makePreviewId, needsPreviewId } from '../tools/preview-id.js'
import type { ToolDefinition } from '../tools/tool.js'
import { z } from 'zod'

export const TEST_TOKEN = `fin_pat_${'a'.repeat(43)}`

type Route = unknown | ((url: URL, body: unknown, headers: Headers) => unknown)

export interface Call {
  method: string
  url: URL
  headers: Headers
  body: unknown
}

/**
 * Fake `fetch`: JSON per `"METHOD /path"` (or `/path` for any method), or a
 * `Response` for errors. Records every call with its parsed JSON body.
 */
export function mockFetch(routes: Record<string, Route>) {
  const calls: Call[] = []
  const fetchImpl = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const method = init?.method ?? 'GET'
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as unknown)
        : init?.body instanceof FormData
          ? init.body
          : undefined
    const headers = new Headers(init?.headers)
    calls.push({ method, url, headers, body })
    const route = routes[`${method} ${url.pathname}`] ?? routes[url.pathname]
    if (route === undefined) return new Response('{}', { status: 404 })
    // A route may answer later (a promise), to hold a request in flight.
    const result: unknown = await (typeof route === 'function'
      ? route(url, body, headers)
      : route)
    if (result instanceof Response) return result
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  return { fetch: fetchImpl, calls }
}

/** An MCP client connected in memory to the server, backed by `routes`. */
export async function connect(
  routes: Record<string, Route>,
  now = new Date('2026-11-14T10:00:00Z'),
) {
  // « Paiements notés » is empty unless the test fills it (#1249).
  const { fetch, calls } = mockFetch({
    'GET /api/capture': { lines: [] },
    ...routes,
  })
  const api = new ApiClient({
    baseUrl: 'http://api.test',
    token: TEST_TOKEN,
    fetch,
  })
  const server = createServer({ api, now: () => now })
  const client = new Client({ name: 'test', version: '0.0.0' })
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ])

  /** Calls that change data: anything but GET and the read-only POST previews. */
  const writes = () =>
    calls.filter(
      (c) => c.method !== 'GET' && !/\/(preview|suggest)$/.test(c.url.pathname),
    )

  /**
   * Calls a tool. A write with `confirm: true` and no `previewId` gets the id
   * of a preview of the same arguments (#834), as a client that previewed
   * first would; `rawCall` sends the arguments as they are.
   */
  async function call(name: string, args: Record<string, unknown> = {}) {
    const tool = (tools as ToolDefinition<z.ZodRawShape>[]).find(
      (t) => t.name === name,
    )
    if (
      tool &&
      needsPreviewId(tool) &&
      args.confirm === true &&
      !('previewId' in args)
    ) {
      const parsed = z.object(tool.inputSchema).safeParse(args)
      if (parsed.success) {
        const previewId = makePreviewId(name, api.callerId, parsed.data, now)
        return rawCall(name, { ...args, previewId })
      }
    }
    return rawCall(name, args)
  }

  async function rawCall(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args })
    const content = result.content as { type: string; text: string }[]
    return {
      text: content.map((c) => c.text).join('\n'),
      isError: result.isError === true,
    }
  }
  return { client, call, rawCall, calls, writes }
}

export function jsonError(
  status: number,
  body: unknown = {},
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}
