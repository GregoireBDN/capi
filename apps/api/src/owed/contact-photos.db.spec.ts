import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import { contactPhotosTable, contactsTable } from '#/database/schema'
import { ContactPhotosService } from './contact-photos.service'
import { ContactsService } from './contacts.service'
import { LinkedService } from './linked/linked.service'

/**
 * A contact's photo (#1227): set, replaced, read and removed through the
 * service, and the database's own rules on the table. Synthetic bytes only,
 * each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** The smallest square JPEG the API keeps: header, 64×64 frame, scan. */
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
  photos: ContactPhotosService
  contacts: ContactsService
  contactId: string
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)('Contact photos (#1227)', () => {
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
        const [contact] = await tx
          .insert(contactsTable)
          .values({ name: 'Camille Fictive' })
          .returning()
        const database = { db: tx } as never
        await fn({
          tx,
          photos: new ContactPhotosService(database),
          contacts: new ContactsService(database, new LinkedService(database)),
          contactId: contact.id,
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

  it('sets, replaces, reads and removes a photo', () =>
    withFixture(async (f) => {
      await expect(f.photos.get(f.contactId)).rejects.toBeInstanceOf(
        NotFoundException,
      )
      expect((await f.contacts.getContact(f.contactId)).photoAt).toBeNull()

      await f.photos.set(f.contactId, tinyJpeg(64))
      await f.photos.set(f.contactId, tinyJpeg(128))
      expect(await f.photos.get(f.contactId)).toBe(
        `data:image/jpeg;base64,${tinyJpeg(128)}`,
      )
      const rows = await f.tx.select().from(contactPhotosTable)
      expect(rows).toHaveLength(1)
      expect((await f.contacts.getContact(f.contactId)).photoAt).toEqual(
        rows[0].updatedAt,
      )

      await f.photos.remove(f.contactId)
      await expect(f.photos.get(f.contactId)).rejects.toBeInstanceOf(
        NotFoundException,
      )
    }))

  it('drops the metadata of the photo kept', () =>
    withFixture(async (f) => {
      const exif = Buffer.concat([
        Buffer.from([0xff, 0xe1, 0x00, 0x0e]),
        Buffer.from('Exif\u0000\u0000GPS 48', 'latin1'),
      ])
      await f.photos.set(f.contactId, tinyJpeg(64, exif))
      expect(await f.photos.get(f.contactId)).toBe(
        `data:image/jpeg;base64,${tinyJpeg(64)}`,
      )
    }))

  it('refuses what is not a small square JPEG, and an unknown contact', () =>
    withFixture(async (f) => {
      await expect(
        f.photos.set(
          f.contactId,
          Buffer.from('not a picture').toString('base64'),
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(
        f.photos.set(f.contactId, tinyJpeg(8)),
      ).rejects.toBeInstanceOf(BadRequestException)
      await expect(
        f.photos.set(crypto.randomUUID(), tinyJpeg(64)),
      ).rejects.toBeInstanceOf(NotFoundException)
    }))

  it('goes with its contact', () =>
    withFixture(async (f) => {
      await f.photos.set(f.contactId, tinyJpeg(64))
      await f.contacts.deleteContact(f.contactId)
      expect(await f.tx.select().from(contactPhotosTable)).toEqual([])
    }))

  describe('database rules', () => {
    it('keeps one photo per contact', () =>
      withFixture(async (f) => {
        await f.tx
          .insert(contactPhotosTable)
          .values({ contactId: f.contactId, image: '/9j/AAAA' })
        expect(
          await f.refused(() =>
            f.tx
              .insert(contactPhotosTable)
              .values({ contactId: f.contactId, image: '/9j/BBBB' }),
          ),
        ).toMatch(/contact_photos_one_per_contact/)
      }))

    it('takes only a JPEG in base64 of at most 48 KiB', () =>
      withFixture(async (f) => {
        const insert = (image: string) => () =>
          f.tx
            .insert(contactPhotosTable)
            .values({ contactId: f.contactId, image })
        expect(await f.refused(insert('iVBORw0KGgo='))).toMatch(
          /contact_photos_image_jpeg/,
        )
        expect(await f.refused(insert('/9j/ not base64'))).toMatch(
          /contact_photos_image_jpeg/,
        )
        // Past the API's own check (`maxLength`), raw SQL.
        const long = `/9j/${'A'.repeat(65_536)}`
        expect(
          await f.refused(() =>
            f.tx.execute(
              sql`insert into contact_photos (contact_id, image) values (${f.contactId}, ${long})`,
            ),
          ),
        ).toMatch(/contact_photos_image_jpeg/)
      }))
  })
})
