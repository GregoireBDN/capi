import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { PinoLogger } from 'nestjs-pino'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AccessTokensService } from '#/auth/access-tokens/access-tokens.service'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { CaptureController } from './capture.controller'
import { CaptureService } from './capture.service'
import { OfflineEntryService } from './offline-entry.service'
import { PhoneCaptureService } from './phone-capture.service'
import { PHONE_KEY_ERRORS } from './phone-errors.filter'

const CAPTURE_KEY = `fin_pat_${'c'.repeat(43)}`
const READ_TOKEN = `fin_pat_${'r'.repeat(43)}`
const WRITE_TOKEN = `fin_pat_${'w'.repeat(43)}`
const REVOKED_KEY = `fin_pat_${'x'.repeat(43)}`

/**
 * The « Capi » shortcut's route (#1018) through the real Nest + Fastify
 * stack: a refused key answers in French, for the phone to show. The token
 * store and the services are stubbed.
 */
describe('POST /api/capture/phone (HTTP)', () => {
  let app: NestFastifyApplication
  const phone = {
    note: vi.fn(() =>
      Promise.resolve({ id: 'line-1', noted: '8,00 € · Café' }),
    ),
  }

  const capture = { confirm: vi.fn(() => Promise.resolve()) }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [CaptureController],
      providers: [
        JwtGuard,
        {
          provide: AccessTokensService,
          useValue: {
            authenticate: (token: string) =>
              Promise.resolve(
                token === CAPTURE_KEY
                  ? { id: 'key', userId: 'user-1', scope: 'capture' }
                  : token === READ_TOKEN
                    ? { id: 'read', userId: 'user-1', scope: 'read' }
                    : token === WRITE_TOKEN
                      ? { id: 'write', userId: 'user-1', scope: 'write' }
                      : null,
              ),
          },
        },
        { provide: CaptureService, useValue: capture },
        { provide: OfflineEntryService, useValue: {} },
        { provide: PhoneCaptureService, useValue: phone },
        {
          provide: PinoLogger,
          useValue: { setContext: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
      ],
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    )
    await app.register(fastifyCookie)
    app.setGlobalPrefix('api')
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    )
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app.close()
  })

  const send = (key: string, payload: object) =>
    app.inject({
      method: 'POST',
      url: '/api/capture/phone',
      headers: { authorization: `Bearer ${key}` },
      payload,
    })

  it('notes the text with the capture key and says what it noted', async () => {
    const response = await send(CAPTURE_KEY, {
      text: '8 € café',
      source: 'dictation',
    })
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ id: 'line-1', noted: '8,00 € · Café' })
    // A capture key reads nothing: its answers never say what is there (#1224).
    expect(phone.note).toHaveBeenLastCalledWith(
      { text: '8 € café', source: 'dictation' },
      expect.any(Date),
      true,
    )
  })

  it('gives a write token (Claude) the real counts', async () => {
    const response = await send(WRITE_TOKEN, {
      text: '8 € café',
      source: 'dictation',
    })
    expect(response.statusCode).toBe(201)
    expect(phone.note).toHaveBeenLastCalledWith(
      { text: '8 € café', source: 'dictation' },
      expect.any(Date),
      false,
    )
  })

  it('tells the phone plainly that a revoked key is refused', async () => {
    const response = await send(REVOKED_KEY, {
      text: '8 € café',
      source: 'dictation',
    })
    expect(response.statusCode).toBe(401)
    expect(response.json().message).toEqual([PHONE_KEY_ERRORS.UNAUTHORIZED])
  })

  it('refuses a read-only token in French', async () => {
    const response = await send(READ_TOKEN, {
      text: '8 € café',
      source: 'dictation',
    })
    expect(response.statusCode).toBe(403)
    expect(response.json().message).toEqual([PHONE_KEY_ERRORS.FORBIDDEN])
  })

  it('confirms a line for a write token only, never the capture key (#1249)', async () => {
    const id = '00000000-0000-4000-8000-0000000000a1'
    const confirm = (key: string) =>
      app.inject({
        method: 'POST',
        url: `/api/capture/${id}/confirm`,
        headers: { authorization: `Bearer ${key}` },
        payload: {},
      })
    expect((await confirm(CAPTURE_KEY)).statusCode).toBe(403)
    expect((await confirm(READ_TOKEN)).statusCode).toBe(403)
    expect(capture.confirm).not.toHaveBeenCalled()
    expect((await confirm(WRITE_TOKEN)).statusCode).toBe(204)
    expect(capture.confirm).toHaveBeenCalledWith(id, {})
  })

  it('refuses another source than the shortcut’s', async () => {
    const response = await send(CAPTURE_KEY, {
      text: '8 € café',
      source: 'claude',
    })
    expect(response.statusCode).toBe(400)
  })
})
