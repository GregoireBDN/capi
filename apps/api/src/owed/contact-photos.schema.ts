import { pgTable, unique, uuid } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { userText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'
import { contactsTable } from './contacts.schema'

/**
 * Longest photo, in base64 characters: a 48 KiB JPEG
 * ({@link PHOTO_MAX_BYTES}).
 */
export const CONTACT_PHOTO_MAX_LENGTH = 65_536

/**
 * A contact's photo (#1227): one small square JPEG per contact, cropped and
 * shrunk on the phone, checked and stripped of its metadata by the API
 * (`common/photo/square-photo.rules.ts`), kept as base64 under the user's key. Its own
 * table so the contact lists never load it. Private data: never logged.
 */
export const contactPhotosTable = pgTable(
  'contact_photos',
  {
    ...coreColumns,
    userId: ownerColumn(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contactsTable.id, { onDelete: 'cascade' }),
    image: userText('contact_photos', 'image', {
      maxLength: CONTACT_PHOTO_MAX_LENGTH,
    }).notNull(),
  },
  (t) => [unique('contact_photos_one_per_contact').on(t.userId, t.contactId)],
)
