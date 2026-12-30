import { ValidationPipe } from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { DrizzleQueryError } from 'drizzle-orm'
import { LoggerModule } from 'nestjs-pino'
import { randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import type { Options } from 'pino-http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { JwtGuard } from '#/auth'
import { AllExceptionsFilter } from '#/common/filters/all-exceptions.filter'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { loggerParams } from '#/config/logger'
import { OwnWordsController } from './own-words.controller'
import { OwnWordsService } from './own-words.service'

const WORD = 'mot-de-synthese'
const SHOP = 'BOUTIQUE-DE-SYNTHESE'

/** A word taught to the assistant is private (#1712): no log line has it. */
describe('the words taught to the assistant, in the logs', () => {
  let app: NestFastifyApplication
  const lines: string[] = []
  const words = {
    learn: vi.fn(),
    forget: vi.fn(() => Promise.resolve()),
  }

  beforeAll(async () => {
    const stream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        lines.push(chunk.toString())
        callback()
      },
    })
    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              ...(loggerParams.pinoHttp as Options),
              level: 'trace',
              transport: undefined,
            },
            stream,
          ],
        }),
      ],
      controllers: [OwnWordsController],
      providers: [
        { provide: OwnWordsService, useValue: words },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideGuard(JwtGuard)
      .useValue({ canActivate: () => true })
      .compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
    )
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })
  afterAll(() => app.close())

  const learn = (payload: object) =>
    app.inject({ method: 'POST', url: '/assistant/words', payload })

  it('has neither the word nor what it names, whatever happens', async () => {
    const said = { word: WORD, kind: 'shop', id: SHOP }
    words.learn.mockResolvedValueOnce({ ...said, name: SHOP })
    expect((await learn(said)).statusCode).toBe(201)
    // Refused, then failing in the database with its values.
    expect((await learn({ ...said, kind: WORD })).statusCode).toBe(400)
    words.learn.mockRejectedValueOnce(
      new DrizzleQueryError(
        'insert into assistant_words (word, shop) values ($1, $2)',
        [WORD, SHOP],
        new Error('refused'),
      ),
    )
    expect((await learn(said)).statusCode).toBe(500)
    const { statusCode } = await app.inject({
      method: 'DELETE',
      url: `/assistant/words/${randomUUID()}`,
    })
    expect(statusCode).toBe(204)

    expect(lines.length).toBeGreaterThanOrEqual(4)
    for (const secret of [WORD, SHOP])
      expect(lines.join('\n')).not.toContain(secret)
  })
})
