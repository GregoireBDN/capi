import type { DatabaseService } from '#/database/database.service'
import { NativePushService } from '../native-push.service'
import { PushService } from '../push.service'
import { type PushSender, WebPushService } from '../web-push.service'

/**
 * The phone channel of a spec that is not about the installed app: Web
 * Push through `sender`, the native channel off (no Apple key).
 */
export function webPushOnly(
  database: DatabaseService,
  sender: PushSender,
): PushService {
  return new PushService(
    new WebPushService(database, sender),
    new NativePushService(database, undefined, null),
  )
}
