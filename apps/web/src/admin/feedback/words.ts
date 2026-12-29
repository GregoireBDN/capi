import type { UsagePlatform } from '@capi/shared/usage'
import type { FeedbackDto } from '#/api/types.gen'
import { SCREEN_LOOK } from '../pages/usage-look'

const PLACES: Record<UsagePlatform, string> = {
  app: 'App',
  web_phone: 'Site, téléphone',
  web_computer: 'Site, ordinateur',
}

export const screenName = ({ screen }: FeedbackDto) => SCREEN_LOOK[screen].name

/** « App, iOS 26.1, 393x852, version 0.16.0 ». */
export const whereFrom = ({ platform, device, appVersion }: FeedbackDto) =>
  [PLACES[platform], device, appVersion && `version ${appVersion}`]
    .filter(Boolean)
    .join(', ')
