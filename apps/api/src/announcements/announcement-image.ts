import { BadRequestException, NotFoundException } from '@nestjs/common'
import { and, eq, isNotNull } from 'drizzle-orm'
import {
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  ANNOUNCEMENT_IMAGE_MAX_SIDE,
  ANNOUNCEMENT_IMAGE_MIN_SIDE,
} from '@capi/shared/announcements'
import { checkJpeg, jpegDataUrl } from '#/common/photo/jpeg.rules'
import type { DatabaseService } from '#/database/database.service'
import { announcementsTable } from '#/database/schema'
import type { AnnouncementImageDto } from './announcements.dto'

/** The admin's picture as it is kept (#1850): its own bytes and no more. */
export function checkedImage(image: string) {
  const jpeg = checkJpeg(image, ANNOUNCEMENT_IMAGE_MAX_BYTES)
  if (!jpeg.ok) throw new BadRequestException(`Image refused: ${jpeg.problem}`)
  const { base64, width, height } = jpeg
  if (
    Math.min(width, height) < ANNOUNCEMENT_IMAGE_MIN_SIDE ||
    Math.max(width, height) > ANNOUNCEMENT_IMAGE_MAX_SIDE
  )
    throw new BadRequestException('Image refused: size')
  return { image: base64, imageWidth: width, imageHeight: height }
}

/** The picture of a message that has one: read alone, never with a list. */
export async function readImage(
  db: DatabaseService['db'],
  id: string,
): Promise<AnnouncementImageDto> {
  const [row] = await db
    .select({
      image: announcementsTable.image,
      width: announcementsTable.imageWidth,
      height: announcementsTable.imageHeight,
    })
    .from(announcementsTable)
    .where(
      and(eq(announcementsTable.id, id), isNotNull(announcementsTable.image)),
    )
  if (!row) throw new NotFoundException()
  // The three are there together (`announcements_image_with_its_sides`).
  return {
    src: jpegDataUrl(row.image!),
    width: row.width!,
    height: row.height!,
  }
}
