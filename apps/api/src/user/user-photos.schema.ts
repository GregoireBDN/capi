import { pgTable, unique } from 'drizzle-orm/pg-core'
import { PHOTO_MAX_LENGTH } from '#/common/photo/square-photo.rules'
import { coreColumns } from '#/database/schema/core.schema'
import { userText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'

/**
 * The account's own photo (#1580): one small square JPEG per user, cropped
 * and shrunk on the device, checked and stripped of its metadata by the API
 * (`common/photo/square-photo.rules.ts`), kept as base64 under the user's
 * key. Its own table so no read of the account loads it. Private data:
 * never logged, never read by another user.
 */
export const userPhotosTable = pgTable(
  'user_photos',
  {
    ...coreColumns,
    userId: ownerColumn(),
    image: userText('user_photos', 'image', {
      maxLength: PHOTO_MAX_LENGTH,
    }).notNull(),
  },
  (t) => [unique('user_photos_one_per_user').on(t.userId)],
)
