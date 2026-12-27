import { Inject, Injectable } from '@nestjs/common'
import { NativePushService } from './native-push.service'
import type { NativeDeviceModel } from './notifications.schema'
import { isAppleWebPushEndpoint } from './push-services'
import {
  type PushOutcome,
  type PushPayload,
  WebPushService,
} from './web-push.service'

/** The name the web app gives a subscription made on each Apple device. */
const WEB_NAME: Readonly<Record<NativeDeviceModel, string>> = {
  iphone: 'iPhone',
  ipad: 'iPad',
}

/**
 * A notification « on the phone » (#1501): to the installed app's phones
 * first, then to the browsers' subscriptions. **One phone is notified
 * once**: when Apple took the notification for an iPhone (or an iPad) of
 * the owner, their web subscriptions made on an iPhone (an iPad) are left
 * out, since the website installed on that phone would show it a second
 * time. They are kept, and notified again as soon as the app is gone or
 * Apple refuses.
 */
@Injectable()
export class PushService {
  constructor(
    @Inject(WebPushService) private readonly web: WebPushService,
    @Inject(NativePushService) private readonly native: NativePushService,
  ) {}

  /** Sends `payload` to every device of the current owner. */
  async sendToAll(kind: string, payload: PushPayload): Promise<PushOutcome[]> {
    const phones = await this.native.sendToAll(kind, payload)
    const reached = new Set(
      phones
        .filter(({ outcome }) => outcome === 'sent')
        .map(({ device }) => WEB_NAME[device.model]),
    )
    const browsers = (await this.web.devices()).filter(
      (device) =>
        !(
          reached.has(device.deviceName) &&
          isAppleWebPushEndpoint(device.endpoint)
        ),
    )
    const sent = await Promise.all(
      browsers.map((device) => this.web.sendTo(kind, device, payload)),
    )
    return [...phones.map(({ outcome }) => outcome), ...sent]
  }
}
