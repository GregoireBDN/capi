import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { findNulCharacter, registerNulCharacterCheck } from './nul-characters'

@Controller('probe')
class ProbeController {
  @Post()
  create(@Body() body: unknown) {
    return { received: body }
  }

  @Get(':name')
  read(@Param('name') name: string, @Query('q') q?: string) {
    return { name, q }
  }
}

async function createApp(withCheck: boolean) {
  const moduleRef = await Test.createTestingModule({
    controllers: [ProbeController],
  }).compile()
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
    { logger: false },
  )
  if (withCheck) registerNulCharacterCheck(app.getHttpAdapter().getInstance())
  app.setGlobalPrefix('api')
  await app.init()
  await app.getHttpAdapter().getInstance().ready()
  return app
}

const post = (app: NestFastifyApplication, payload: string) =>
  app.inject({
    method: 'POST',
    url: '/api/probe',
    headers: { 'content-type': 'application/json' },
    payload,
  })

describe('findNulCharacter', () => {
  it('names the first field holding a NUL, at any depth', () => {
    expect(findNulCharacter({ name: 'ok' })).toBeUndefined()
    expect(findNulCharacter({ name: 'zz\u0000' })).toBe('name')
    expect(findNulCharacter({ changes: { note: 'a\u0000b' } })).toBe(
      'changes.note',
    )
    expect(
      findNulCharacter({ items: [{ label: 'a' }, { label: '\u0000' }] }),
    ).toBe('items[1].label')
    expect(findNulCharacter('\u0000')).toBe('(body)')
    expect(findNulCharacter({ q: '\u0000' }, 'query')).toBe('query.q')
  })

  it('refuses a NUL in a key too', () => {
    expect(findNulCharacter({ meta: { 'a\u0000': 1 } })).toBe('meta.a\\0')
  })

  it('leaves scalars, null and empty values alone', () => {
    for (const value of [null, undefined, 0, true, '', [], {}, [null, 1]])
      expect(findNulCharacter(value)).toBeUndefined()
  })
})

describe('NUL characters refused (#823)', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    app = await createApp(true)
  })

  afterAll(async () => {
    await app.close()
  })

  it('answers 400 naming the field to a NUL in a name', async () => {
    const response = await post(app, '{"name":"zz\\u0000"}')

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      message: ['name must not contain a NUL character'],
      path: '/api/probe',
    })
  })

  it('refuses one in a nested field, a query or a path parameter', async () => {
    const nested = await post(app, '{"shares":{"items":[{"label":"\\u0000"}]}}')
    expect(nested.statusCode).toBe(400)
    expect(nested.json<{ message: string[] }>().message).toEqual([
      'shares.items[0].label must not contain a NUL character',
    ])

    const query = await app.inject({ method: 'GET', url: '/api/probe/a?q=%00' })
    expect(query.statusCode).toBe(400)
    expect(query.json<{ message: string[] }>().message).toEqual([
      'query.q must not contain a NUL character',
    ])

    const param = await app.inject({ method: 'GET', url: '/api/probe/a%00' })
    expect(param.statusCode).toBe(400)
  })

  it('leaves ordinary text alone, accents and emoji included', async () => {
    const response = await post(app, '{"name":"Épargne 🐷 \\\\0"}')
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ received: { name: 'Épargne 🐷 \\0' } })

    const read = await app.inject({ method: 'GET', url: '/api/probe/a?q=b' })
    expect(read.statusCode).toBe(200)
  })

  it('lets a NUL through without it (what reached Postgres)', async () => {
    const unprotected = await createApp(false)
    try {
      const response = await post(unprotected, '{"name":"zz\\u0000"}')
      expect(response.statusCode).toBe(201)
    } finally {
      await unprotected.close()
    }
  })
})
