import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import * as webPush from 'web-push'
import { env } from '#/config/env'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import {
  pushSubscriptionsTable,
  webPushKeysTable,
  type PushSubscriptionRow,
} from './notifications.schema'
import { isPushServiceEndpoint } from './push-services'

/** What a push carries to the service worker (`apps/web/src/sw/push.ts`). */
export interface PushPayload {
  title: string
  body?: string
  /** The page a tap opens, a path of the app. */
  url: string
  /** The app badge: the count of « À revoir », 0 clears it. */
  badge?: number
}

/** What became of one push. */
export type PushOutcome = 'sent' | 'gone' | 'failed'

/** Sends one push; `web-push`'s by default, a fake in specs. */
export type PushSender = (
  subscription: webPush.PushSubscription,
  payload: string,
  options: webPush.RequestOptions,
) => Promise<{ statusCode: number }>

export const PUSH_SENDER = Symbol('PUSH_SENDER')

interface VapidKeys {
  publicKey: string
  privateKey: string
}

/** A push not delivered within a day is dropped by the push service. */
const TTL_SECONDS = 24 * 60 * 60

/**
 * Web Push (#721): the server's VAPID keys, and one push to each device
 * of the current owner (row-level security). A 404 or 410 from the push
 * service means the device unsubscribed: its row is deleted. So is a row
 * whose endpoint is not a known push service (#764), which is never
 * called. Logs carry the kind and the HTTP status only, never the text or
 * the endpoint.
 */
@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name)
  private keys: Promise<VapidKeys> | null = null
  private readonly sender: PushSender

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional() @Inject(PUSH_SENDER) sender?: PushSender,
  ) {
    this.sender = sender ?? webPush.sendNotification
  }

  /** The public key the browser subscribes with (`applicationServerKey`). */
  async publicKey(): Promise<string> {
    return (await this.vapidKeys()).publicKey
  }

  /** Every device of the current owner. */
  devices(): Promise<PushSubscriptionRow[]> {
    return this.database.db
      .select()
      .from(pushSubscriptionsTable)
      .orderBy(pushSubscriptionsTable.createdAt)
  }

  /** Sends `payload` to every device of the current owner. */
  async sendToAll(kind: string, payload: PushPayload): Promise<PushOutcome[]> {
    const devices = await this.devices()
    return Promise.all(
      devices.map((device) => this.sendTo(kind, device, payload)),
    )
  }

  /** Sends `payload` to one device of the current owner. */
  async sendTo(
    kind: string,
    device: PushSubscriptionRow,
    payload: PushPayload,
  ): Promise<PushOutcome> {
    // Only ever a known push service (#764): a row from before the check
    // is never called, and goes like an unsubscribed device.
    if (!isPushServiceEndpoint(device.endpoint)) {
      await this.database.db
        .delete(pushSubscriptionsTable)
        .where(eq(pushSubscriptionsTable.id, device.id))
      this.logger.warn(`push ${kind}: unknown push service, device removed`)
      return 'gone'
    }
    const keys = await this.vapidKeys()
    let status: number
    try {
      const response = await this.sender(
        {
          endpoint: device.endpoint,
          keys: { p256dh: device.p256dh, auth: device.auth },
        },
        JSON.stringify(payload),
        {
          vapidDetails: { subject: vapidSubject(), ...keys },
          TTL: TTL_SECONDS,
          urgency: 'normal',
          timeout: 10_000,
        },
      )
      status = response.statusCode
    } catch (error) {
      status = (error as { statusCode?: number }).statusCode ?? 0
    }
    if (status >= 200 && status < 300) {
      await this.database.db
        .update(pushSubscriptionsTable)
        .set({ lastUsedAt: sql`now()` })
        .where(eq(pushSubscriptionsTable.id, device.id))
      this.logger.log(`push ${kind}: ${status}`)
      return 'sent'
    }
    if (status === 404 || status === 410) {
      await this.database.db
        .delete(pushSubscriptionsTable)
        .where(eq(pushSubscriptionsTable.id, device.id))
      this.logger.log(`push ${kind}: ${status}, device removed`)
      return 'gone'
    }
    this.logger.warn(`push ${kind}: ${status || 'network error'}`)
    return 'failed'
  }

  private vapidKeys(): Promise<VapidKeys> {
    this.keys ??= this.loadKeys().catch((error: unknown) => {
      this.keys = null
      throw error
    })
    return this.keys
  }

  private async loadKeys(): Promise<VapidKeys> {
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
      return {
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      }
    }
    // Global data: read and written outside any owner's transaction.
    return outsideOwnerScope(async () => {
      const made = webPush.generateVAPIDKeys()
      await this.database.db
        .insert(webPushKeysTable)
        .values(made)
        .onConflictDoNothing()
      const [row] = await this.database.db
        .select({
          publicKey: webPushKeysTable.publicKey,
          privateKey: webPushKeysTable.privateKey,
        })
        .from(webPushKeysTable)
        .limit(1)
      return row
    })
  }
}

/** Who the push services may contact about Capi's pushes. */
export function vapidSubject(): string {
  if (env.VAPID_SUBJECT) return env.VAPID_SUBJECT
  if (env.APP_URL.startsWith('https://')) return new URL(env.APP_URL).origin
  const address = /<([^>]+)>/.exec(env.EMAIL_FROM)?.[1] ?? env.EMAIL_FROM
  return `mailto:${address.trim()}`
}
