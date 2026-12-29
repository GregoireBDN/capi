import { USAGE_PLACES } from '@capi/shared/usage'
import type { FeedbackDto } from '#/api/types.gen'
import { SCREEN_LOOK } from '../pages/usage-look'

/** The page it was sent from; none known on a screen the counters skip. */
export const screenName = ({ screen }: FeedbackDto) =>
  screen ? SCREEN_LOOK[screen].name : 'Un retour'

/** « App, iOS 26.1, 393x852, version 0.16.0 ». */
export const whereFrom = ({ platform, device, appVersion }: FeedbackDto) =>
  [USAGE_PLACES[platform], device, appVersion && `version ${appVersion}`]
    .filter(Boolean)
    .join(', ')
