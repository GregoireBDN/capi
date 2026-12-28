import { BadRequestException, Injectable } from '@nestjs/common'
import { LOCKED_TEXT, UNREADABLE_TEXT } from '#/common/encryption/user-text'
import {
  checkSquarePhoto,
  photoDataUrl,
} from '#/common/photo/square-photo.rules'
import { DatabaseService } from '#/database/database.service'
import { userPhotosTable } from '#/database/schema'

/**
 * The account's own photo (#1580): set, read and removed by its user alone.
 * Row-level security keeps every query to the caller's row, so nothing here
 * names a user.
 */
@Injectable()
export class UserPhotoService {
  constructor(private readonly database: DatabaseService) {}

  /** The photo as a JPEG data URL; null when none, or when it can't open. */
  async get(): Promise<string | null> {
    const [row] = await this.database.db
      .select({ image: userPhotosTable.image })
      .from(userPhotosTable)
    if (!row || row.image === LOCKED_TEXT || row.image === UNREADABLE_TEXT) {
      return null
    }
    return photoDataUrl(row.image)
  }

  /** Sets or replaces the photo. */
  async set(image: string): Promise<void> {
    const checked = checkSquarePhoto(image)
    if (!checked.ok) {
      throw new BadRequestException(`Photo refused: ${checked.problem}`)
    }
    await this.database.db
      .insert(userPhotosTable)
      .values({ image: checked.base64 })
      .onConflictDoUpdate({
        target: userPhotosTable.userId,
        set: { image: checked.base64 },
      })
  }

  async remove(): Promise<void> {
    await this.database.db.delete(userPhotosTable)
  }
}
