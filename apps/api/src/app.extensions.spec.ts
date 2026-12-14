import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from './app.module'
import { createFastifyAdapter } from './config/fastify-adapter'
import { DatabaseService } from './database/database.service'
import { NotificationsService } from './notifications'
import { RecurringExtensions, RecurringService } from './recurring'
import { TransactionExtensions } from './transactions'

// The app's request logger is not needed here.
vi.mock('./config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./config/logger')>()
  return {
    ...actual,
    loggerParams: { pinoHttp: { level: 'silent' } },
  }
})

/**
 * The extension points of the core domains (#1150) are filled by the modules
 * built on them when the app starts: a lower domain never imports a higher
 * one, so nothing but this wiring tells it what they add.
 */
describe('extension points of the core domains', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({
        get db() {
          throw new Error('No database in this spec')
        },
        ping: () => Promise.resolve(),
      })
      .compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    )
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  it('a listed page of transactions gets the prepaid suggestions of recurring', () => {
    const extensions = app.get(TransactionExtensions)
    expect(extensions.prepaidSuggestions()).not.toBeNull()
  })

  it('the recurring items shared with a contact get their shares from owed', () => {
    const extensions = app.get(RecurringExtensions)
    expect(extensions.sharesRegistered).toBe(true)
    expect(
      (app.get(RecurringService) as unknown as { hooks: unknown }).hooks,
    ).toBe(extensions)
  })

  it('a notice about shared claims names them from owed', () => {
    expect(app.get(NotificationsService).notices.claimsReader()).not.toBeNull()
  })
})
