import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import { userPhotosTable } from '#/database/schema'
import { UserPhotoService } from './user-photo.service'

/**
 * The account's own photo (#1580): set, replaced, read and removed through
 * the service, and the database's own rules on the table. Synthetic bytes
 * only, each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const DATA_URL = 'data:image/jpeg;base64,'

/** The smallest square JPEG the API keeps: header, frame, scan. */
function tinyJpeg(side = 64, extra: Buffer = Buffer.alloc(0)): string {
  const segment = (marker: number, payload: Buffer) => {
    const head = Buffer.from([0xff, marker, 0, 0])
    head.writeUInt16BE(payload.length + 2, 2)
    return Buffer.concat([head, payload])
  }
  const frame = Buffer.alloc(9)
  frame[0] = 8
  frame.writeUInt16BE(side, 1)
  frame.writeUInt16BE(side, 3)
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    extra,
    segment(0xc0, frame),
    segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0xd9]),
  ]).toString('base64')
}

interface Fixture {
  tx: Tx
  photos: UserPhotoService
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)('The account photo (#1580)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function withFixture(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        await fn({
          tx,
          photos: new UserPhotoService({ db: tx } as never),
          refused: async (statement) => {
            try {
              await tx.transaction(async () => {
                await statement()
              })
            } catch (error) {
              const cause = (error as { cause?: { message?: string } }).cause
              return cause?.message ?? (error as Error).message
            }
            throw new Error('expected the database to refuse it')
          },
        })
        throw ROLLBACK
      })
      .catch((error) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('sets, replaces, reads and removes the photo', () =>
    withFixture(async (f) => {
      expect(await f.photos.get()).toBeNull()

      await f.photos.set(tinyJpeg(64))
      await f.photos.set(`${DATA_URL}${tinyJpeg(128)}`)
      expect(await f.photos.get()).toBe(`${DATA_URL}${tinyJpeg(128)}`)
      expect(await f.tx.select().from(userPhotosTable)).toHaveLength(1)

      await f.photos.remove()
      expect(await f.photos.get()).toBeNull()
    }))

  it('drops the metadata of the photo kept', () =>
    withFixture(async (f) => {
      const exif = Buffer.concat([
        Buffer.from([0xff, 0xe1, 0, 12]),
        Buffer.from('Exif\u0000\u0000GPS!', 'latin1'),
      ])
      await f.photos.set(tinyJpeg(64, exif))
      expect(await f.photos.get()).toBe(`${DATA_URL}${tinyJpeg(64)}`)
    }))

  it('refuses what is not a small square JPEG', () =>
    withFixture(async (f) => {
      await expect(
        f.photos.set(Buffer.from('not a picture').toString('base64')),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(f.photos.set(tinyJpeg(8))).rejects.toBeInstanceOf(
        BadRequestException,
      )
      expect(await f.photos.get()).toBeNull()
    }))

  describe('database rules', () => {
    it('keeps one photo per user', () =>
      withFixture(async (f) => {
        await f.tx.insert(userPhotosTable).values({ image: '/9j/AAAA' })
        expect(
          await f.refused(() =>
            f.tx.insert(userPhotosTable).values({ image: '/9j/BBBB' }),
          ),
        ).toMatch(/user_photos_one_per_user/)
      }))

    it('takes only a JPEG in base64 of at most 48 KiB', () =>
      withFixture(async (f) => {
        const insert = (image: string) => () =>
          f.tx.insert(userPhotosTable).values({ image })
        expect(await f.refused(insert('iVBORw0KGgo='))).toMatch(
          /user_photos_image_jpeg/,
        )
        expect(await f.refused(insert('/9j/not base64!'))).toMatch(
          /user_photos_image_jpeg/,
        )
        // Past the API's own check (`maxLength`), raw SQL.
        const long = `/9j/${'A'.repeat(65_536)}`
        expect(
          await f.refused(() =>
            f.tx.execute(
              sql`insert into user_photos (image) values (${long})`,
            ),
          ),
        ).toMatch(/user_photos_image_jpeg/)
      }))
  })
})
