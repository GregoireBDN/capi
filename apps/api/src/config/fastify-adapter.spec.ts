import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { registerMultipart } from '#/imports/upload/multipart'
import { createFastifyAdapter } from './fastify-adapter'

/**
 * Only JSON bodies (and the upload routes' multipart) are read (#825): a form
 * or text body, which another site can send with no preflight, gets 415.
 */

@Controller()
class EchoController {
  @Post('echo')
  @HttpCode(200)
  echo(@Body() body: unknown) {
    return { body: body ?? null }
  }
}

describe('createFastifyAdapter: body types', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [EchoController],
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter([]),
      { logger: false },
    )
    await registerMultipart(app)
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app.close()
  })

  function post(payload: string, contentType: string) {
    return app.inject({
      method: 'POST',
      url: '/echo',
      payload,
      headers: { 'content-type': contentType },
    })
  }

  it('reads a JSON body', async () => {
    const response = await post('{"name":"Alice"}', 'application/json')
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ body: { name: 'Alice' } })
  })

  it('reads a JSON body with a charset', async () => {
    const response = await post(
      '{"name":"Alice"}',
      'application/json; charset=utf-8',
    )
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ body: { name: 'Alice' } })
  })

  it.each([
    ['application/x-www-form-urlencoded', 'name=Alice'],
    ['application/x-www-form-urlencoded; charset=utf-8', 'name=Alice'],
    ['text/plain', '{"name":"Alice"}'],
    ['text/plain; charset=utf-8', '{"name":"Alice"}'],
    ['application/xml', '<name>Alice</name>'],
  ])('refuses a %s body with 415', async (contentType, payload) => {
    const response = await post(payload, contentType)
    expect(response.statusCode).toBe(415)
  })

  it('still lets a multipart body through to the route', async () => {
    const boundary = 'capi-boundary'
    const response = await post(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.csv"\r\nContent-Type: text/csv\r\n\r\na;b\r\n--${boundary}--\r\n`,
      `multipart/form-data; boundary=${boundary}`,
    )
    expect(response.statusCode).toBe(200)
  })

  it('still accepts a POST with no body', async () => {
    const response = await app.inject({ method: 'POST', url: '/echo' })
    expect(response.statusCode).toBe(200)
  })
})
