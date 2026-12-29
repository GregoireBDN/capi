import type { FeedbackDto } from '#/api/types.gen'
import { SCREEN_LOOK } from '../pages/usage-look'

/** The page it was sent from; none known on a screen the counters skip. */
export const screenName = ({ screen, kind }: FeedbackDto) => {
  if (kind === 'answer') return 'Demander à Capi'
  return screen ? SCREEN_LOOK[screen].name : 'Un retour'
}

const SENT_FROM: Record<FeedbackDto['platform'], string> = {
  app: 'dans l’app',
  web_phone: 'sur téléphone',
  web_computer: 'sur ordinateur',
}

/** « Patrimoine, sur ordinateur »: the rest of the device is for Claude. */
export const pictureOf = (feedback: FeedbackDto) =>
  `${screenName(feedback)}, ${SENT_FROM[feedback.platform]}`
