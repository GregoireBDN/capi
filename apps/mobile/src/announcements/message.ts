import type { AnnouncementPage } from '@capi/shared/announcements'
import type { Href } from 'expo-router'
import { announcementsControllerNext, announcementsControllerView } from '#/api'
import type { AnnouncementDto } from '#/api/types.gen'

/** Where the key of a written message leads, the web's own addresses. */
export const MESSAGE_PAGES = {
  statements: '/import',
  budget: '/budget',
  accounts: '/accounts',
  notifications: '/settings/notifications',
  modules: '/settings/modules',
} as const satisfies Record<AnnouncementPage, Href>

let asked: { opening: string; answer: Promise<AnnouncementDto | null> } | null =
  null

/**
 * The admin's message still to be shown to this user (#1850), asked once an
 * opening (`userId` and the day): whatever is read again meanwhile, a second
 * message never comes behind the first. A failure is nothing to show.
 */
export function askMessage(
  opening: string,
  ios: number | null,
): Promise<AnnouncementDto | null> {
  if (asked?.opening !== opening)
    asked = {
      opening,
      answer: announcementsControllerNext({
        body: { surface: 'app', ios },
      }).then(
        ({ data }) => data?.announcement ?? null,
        () => null,
      ),
    }
  return asked.answer
}

/** Told as it goes: a message not marked is only shown once more. */
export const markMessage = ({ id }: AnnouncementDto, done: boolean) =>
  void announcementsControllerView({ path: { id }, body: { done } }).catch(
    () => undefined,
  )

let waiting: AnnouncementDto | null = null

/** Handed to its screen, which opens next. */
export const giveMessage = (message: AnnouncementDto) => {
  waiting = message
}

/** What the screen shows; null when its address was opened by hand. */
export const givenMessage = () => waiting

/** The welcome's column, inside its margins, and the most of the height. */
const MARGINS = 40
const WIDEST = 420
const TALLEST = 0.44

/** A picture drawn whole in the room it has, never larger than it is. */
export function pictureSize(
  image: { width: number; height: number },
  window: { width: number; height: number },
): { width: number; height: number } {
  const scale = Math.min(
    1,
    Math.min(window.width - MARGINS, WIDEST) / image.width,
    (window.height * TALLEST) / image.height,
  )
  return { width: image.width * scale, height: image.height * scale }
}
