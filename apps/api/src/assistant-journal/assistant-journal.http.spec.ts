import fastifyCookie from '@fastify/cookie'
import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common'
import { APP_INTERCEPTOR } from '@nestjs/core'
import { JwtModule, JwtService } from '@nestjs/jwt'
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AccessTokensService } from '#/auth/access-tokens/access-tokens.service'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { AssistantJournalInterceptor } from './assistant-journal.interceptor'
import { AssistantJournalService } from './assistant-journal.service'

const WRITE_TOKEN = `fin_pat_${'w'.repeat(43)}`
const ROW = '0b6f8a52-3c1d-4e8f-9a7b-2d5c6e1f0a9b'

@UseGuards(JwtGuard)
@Controller('transactions')
class TransactionsDouble {
  @Post('manual')
  @TokenAccess('write')
  add(@Body() body: { fail?: boolean }) {
    if (body.fail) throw new BadRequestException()
    return { id: ROW, label: 'Libellé fictif', amountCents: -1234 }
  }

  @Patch(':id')
  @TokenAccess('write')
  change(@Param('id') id: string) {
    return { id }
  }
}

@UseGuards(JwtGuard)
@Controller('elsewhere')
class ElsewhereDouble {
  @Post()
  @TokenAccess('write')
  write() {
    return { id: ROW }
  }
}

/**
 * #1058: the journal entry of a token's write, through the real Nest +
 * Fastify stack (the journal's store is stubbed; the database side is in
 * `assistant-journal.spec.ts`).
 */
describe('Assistants journal (HTTP)', () => {
  let app: NestFastifyApplication
  let cookie: string
  const journal = { record: vi.fn(() => Promise.resolve()) }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [TransactionsDouble, ElsewhereDouble],
      providers: [
        JwtGuard,
        {
          provide: AccessTokensService,
          useValue: {
            authenticate: (token: string) =>
              Promise.resolve(
                token === WRITE_TOKEN
                  ? { id: 'tok-write', userId: 'user-1', scope: 'write' }
                  : null,
              ),
            recordUse: () => Promise.resolve(),
          },
        },
        {
          provide: UserKeysService,
          useValue: { dataKeyForNewToken: () => Promise.resolve(null) },
        },
        { provide: AssistantJournalService, useValue: journal },
        { provide: APP_INTERCEPTOR, useClass: AssistantJournalInterceptor },
      ],
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    )
    await app.register(fastifyCookie)
    app.setGlobalPrefix('api')
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
    cookie = `token=${app.get(JwtService).sign({ sub: 'user-1' })}`
  })

  afterAll(() => app.close())
  beforeEach(() => journal.record.mockClear())

  const send = (
    method: 'POST' | 'PATCH',
    url: string,
    auth: 'token' | 'session',
    payload: object = {},
  ) =>
    app.inject({
      method,
      url,
      payload,
      headers:
        auth === 'token'
          ? { authorization: `Bearer ${WRITE_TOKEN}` }
          : { cookie },
    })

  it('writes one entry for a token’s write, with ids only', async () => {
    const res = await send('POST', '/api/transactions/manual', 'token')
    expect(res.statusCode).toBe(201)
    expect(journal.record).toHaveBeenCalledTimes(1)
    expect(journal.record).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'tok-write' }),
      { subject: 'transactions', verb: 'added', rowCount: 1, rowIds: [ROW] },
    )
    expect(JSON.stringify(journal.record.mock.calls)).not.toMatch(
      /Libellé|1234/,
    )
  })

  it('names the row of the path', async () => {
    await send('PATCH', `/api/transactions/${ROW}`, 'token')
    expect(journal.record).toHaveBeenCalledWith(expect.anything(), {
      subject: 'transactions',
      verb: 'changed',
      rowCount: 1,
      rowIds: [ROW],
    })
  })

  it('writes none for the same write made in the app (session)', async () => {
    const res = await send('POST', '/api/transactions/manual', 'session')
    expect(res.statusCode).toBe(201)
    expect(journal.record).not.toHaveBeenCalled()
  })

  it('writes none when the write fails', async () => {
    const res = await send('POST', '/api/transactions/manual', 'token', {
      fail: true,
    })
    expect(res.statusCode).toBe(400)
    expect(journal.record).not.toHaveBeenCalled()
  })

  it('writes none for a route the journal does not know', async () => {
    await send('POST', '/api/elsewhere', 'token')
    expect(journal.record).not.toHaveBeenCalled()
  })
})
