import Fastify from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isAdminPath, readEdge, registerPublicEdgeFilter } from './edge'

describe('readEdge (X-Capi-Edge, #568)', () => {
  it('reads public and tailnet, whatever the case', () => {
    expect(readEdge({ 'x-capi-edge': 'public' })).toBe('public')
    expect(readEdge({ 'x-capi-edge': ' Public ' })).toBe('public')
    expect(readEdge({ 'x-capi-edge': 'tailnet' })).toBe('tailnet')
    expect(readEdge({ 'x-capi-edge': ['public', 'tailnet'] })).toBe('public')
  })

  it('counts a missing or unknown header as the tailnet, unless required', () => {
    expect(readEdge({})).toBe('tailnet')
    expect(readEdge(undefined)).toBe('tailnet')
    expect(readEdge({ 'x-capi-edge': 'other' })).toBe('tailnet')
    expect(readEdge({}, true)).toBe('public')
    expect(readEdge({ 'x-capi-edge': 'other' }, true)).toBe('public')
    expect(readEdge({ 'x-capi-edge': 'tailnet' }, true)).toBe('tailnet')
  })
})

describe('isAdminPath', () => {
  it('matches the admin API only', () => {
    expect(isAdminPath('/api/admin')).toBe(true)
    expect(isAdminPath('/api/admin/users?x=1')).toBe(true)
    expect(isAdminPath('/api/Admin/users')).toBe(true)
    expect(isAdminPath('/api/administration')).toBe(false)
    expect(isAdminPath('/api/accounts?q=/api/admin/')).toBe(false)
  })
})

describe('registerPublicEdgeFilter', () => {
  const app = Fastify()
  const strict = Fastify()

  beforeAll(async () => {
    for (const [server, required] of [
      [app, false],
      [strict, true],
    ] as const) {
      registerPublicEdgeFilter(server, required)
      server.get('/api/admin/users', () => ({ ok: true }))
      server.get('/api/accounts', () => ({ ok: true }))
      await server.ready()
    }
  })

  afterAll(async () => {
    await app.close()
    await strict.close()
  })

  const get = (server: typeof app, url: string, edge?: string) =>
    server.inject({
      method: 'GET',
      url,
      headers: edge ? { 'x-capi-edge': edge } : {},
    })

  it('answers 404 on the admin API from the public edge', async () => {
    expect((await get(app, '/api/admin/users', 'public')).statusCode).toBe(404)
    expect((await get(app, '/api/accounts', 'public')).statusCode).toBe(200)
    expect((await get(app, '/api/admin/users', 'tailnet')).statusCode).toBe(200)
    expect((await get(app, '/api/admin/users')).statusCode).toBe(200)
  })

  it('treats a missing header as public once required', async () => {
    expect((await get(strict, '/api/admin/users')).statusCode).toBe(404)
    expect((await get(strict, '/api/admin/users', 'tailnet')).statusCode).toBe(
      200,
    )
  })
})
