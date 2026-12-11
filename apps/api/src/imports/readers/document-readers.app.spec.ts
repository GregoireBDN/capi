import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppModule } from '#/app.module'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import { ImportsService } from '#/imports/imports.service'
import { DocumentReaders } from './document-readers'

/**
 * The document readers as the API starts (#974): the payslips module has
 * registered its reader in the one registry the import's `identify` asks.
 */
describe('Document readers in the app', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({
        get db(): never {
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

  it('holds the payslip reader, shared with the imports service', () => {
    const documents = app.get(DocumentReaders)
    expect(documents.formats).toEqual(['payslip'])
    const imports = app.get(ImportsService) as unknown as {
      documents?: DocumentReaders
    }
    expect(imports.documents).toBe(documents)
  })
})
