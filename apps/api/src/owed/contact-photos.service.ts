import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { LOCKED_TEXT, UNREADABLE_TEXT } from '#/common/encryption/user-text'
import { DatabaseService } from '#/database/database.service'
import { contactPhotosTable } from '#/database/schema'
import {
  checkSquarePhoto,
  photoDataUrl,
} from '#/common/photo/square-photo.rules'
import { type Executor, requireContact } from './owed-store'

/** When each contact's photo last changed, by contact id. */
export async function photoDates(
  executor: Executor,
): Promise<Map<string, Date>> {
  const rows = await executor
    .select({
      contactId: contactPhotosTable.contactId,
      updatedAt: contactPhotosTable.updatedAt,
    })
    .from(contactPhotosTable)
  return new Map(rows.map((row) => [row.contactId, row.updatedAt]))
}

/**
 * A contact's photo (#1227): set, read and removed by the owner, checked by
 * `common/photo/square-photo.rules.ts`. The contact lists carry only the day it last
 * changed (`photoAt`), the picture comes from its own route.
 */
@Injectable()
export class ContactPhotosService {
  constructor(private readonly database: DatabaseService) {}

  /** The photo as a JPEG data URL; 404 when none, or when it can't open. */
  async get(contactId: string): Promise<string> {
    const [row] = await this.database.db
      .select({ image: contactPhotosTable.image })
      .from(contactPhotosTable)
      .where(eq(contactPhotosTable.contactId, contactId))
    if (!row || row.image === LOCKED_TEXT || row.image === UNREADABLE_TEXT) {
      throw new NotFoundException('No photo')
    }
    return photoDataUrl(row.image)
  }

  /** Sets or replaces the photo. */
  async set(contactId: string, image: string): Promise<void> {
    const checked = checkSquarePhoto(image)
    if (!checked.ok) {
      throw new BadRequestException(`Photo refused: ${checked.problem}`)
    }
    await this.database.db.transaction(async (tx) => {
      await requireContact(tx, contactId)
      await tx
        .insert(contactPhotosTable)
        .values({ contactId, image: checked.base64 })
        .onConflictDoUpdate({
          target: [contactPhotosTable.userId, contactPhotosTable.contactId],
          set: { image: checked.base64 },
        })
    })
  }

  async remove(contactId: string): Promise<void> {
    await requireContact(this.database.db, contactId)
    await this.database.db
      .delete(contactPhotosTable)
      .where(eq(contactPhotosTable.contactId, contactId))
  }
}
