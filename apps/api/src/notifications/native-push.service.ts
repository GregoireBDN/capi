import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  type ApnsKey,
  ApnsProviderToken,
  type ApnsSender,
  sendToApple,
} from './apns-client'
import { apnsKeyFrom } from './apns.config'
import {
  nativeDevicesTable,
  type NativeDeviceRow,
} from './notifications.schema'
import type { PushOutcome, PushPayload } from './web-push.service'

export const APNS_SENDER = Symbol('APNS_SENDER')
export const APNS_KEY = Symbol('APNS_KEY')

/** What a phone to register says of itself. */
export type NativeDeviceInput = Pick<
  NativeDeviceRow,
  'token' | 'model' | 'environment' | 'deviceName'
>

/** A push not delivered within a day is dropped by Apple. */
const TTL_SECONDS = 24 * 60 * 60

/**
 * The installed app's notifications (#1501), sent straight to Apple's push
 * service, one to each phone of the current owner (row-level security).
 * Off, and silent, while the environment gives no key. Only a 410 from
 * Apple deletes a phone's row: the app was removed or its token replaced.
 * Logs carry the kind, the HTTP status and Apple's reason only, never the
 * text or the token.
 */
@Injectable()
export class NativePushService {
  private readonly logger = new Logger(NativePushService.name)
  private readonly sender: ApnsSender
  private readonly key: ApnsKey | null
  private readonly providerToken: ApnsProviderToken | null

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional() @Inject(APNS_SENDER) sender?: ApnsSender,
    @Optional() @Inject(APNS_KEY) key?: ApnsKey | null,
  ) {
    this.sender = sender ?? sendToApple
    this.key = key === undefined ? apnsKeyFrom() : key
    this.providerToken = this.key ? new ApnsProviderToken(this.key) : null
  }

  /** Whether the server holds Apple's key: without it nothing is sent. */
  get enabled(): boolean {
    return this.key !== null
  }

  /** Every phone of the current owner the installed app runs on. */
  devices(): Promise<NativeDeviceRow[]> {
    return this.database.db
      .select()
      .from(nativeDevicesTable)
      .orderBy(nativeDevicesTable.createdAt)
  }

  /** Registers the calling phone, or renews what it said of itself. */
  async register(device: NativeDeviceInput): Promise<NativeDeviceRow> {
    const [row] = await this.database.db
      .insert(nativeDevicesTable)
      .values(device)
      .onConflictDoUpdate({
        target: [nativeDevicesTable.userId, nativeDevicesTable.token],
        set: {
          model: sql`excluded.model`,
          environment: sql`excluded.environment`,
          deviceName: sql`excluded.device_name`,
        },
      })
      .returning()
    return row
  }

  /** « Retirer »: false when the current owner has no such phone. */
  async remove(id: string): Promise<boolean> {
    const removed = await this.database.db
      .delete(nativeDevicesTable)
      .where(eq(nativeDevicesTable.id, id))
      .returning({ id: nativeDevicesTable.id })
    return removed.length > 0
  }

  /** Sends `payload` to every phone of the current owner; none when off. */
  async sendToAll(
    kind: string,
    payload: PushPayload,
  ): Promise<{ device: NativeDeviceRow; outcome: PushOutcome }[]> {
    if (!this.enabled) return []
    const devices = await this.devices()
    return Promise.all(
      devices.map(async (device) => ({
        device,
        outcome: await this.sendTo(kind, device, payload),
      })),
    )
  }

  /** Sends `payload` to one phone of the current owner. */
  async sendTo(
    kind: string,
    device: NativeDeviceRow,
    payload: PushPayload,
  ): Promise<PushOutcome> {
    if (!this.key || !this.providerToken) return 'failed'
    let status = 0
    let reason = ''
    try {
      const now = Date.now()
      const response = await this.sender({
        environment: device.environment,
        token: device.token,
        authorization: `bearer ${this.providerToken.at(now)}`,
        topic: this.key.topic,
        expiresAt: Math.floor(now / 1000) + TTL_SECONDS,
        body: JSON.stringify(applePayload(payload)),
      })
      status = response.status
      reason = response.reason ?? ''
    } catch {
      // A network error, or a key Apple's format refuses: nothing went.
    }
    if (status === 200) {
      await this.database.db
        .update(nativeDevicesTable)
        .set({ lastUsedAt: sql`now()` })
        .where(eq(nativeDevicesTable.id, device.id))
      this.logger.log(`native push ${kind}: ${status}`)
      return 'sent'
    }
    if (status === 410) {
      await this.remove(device.id)
      this.logger.log(`native push ${kind}: ${status}, device removed`)
      return 'gone'
    }
    // Apple no longer takes the provider token: a new one next time.
    if (status === 403) this.providerToken.forget()
    this.logger.warn(
      `native push ${kind}: ${status || 'network error'}${reason ? ` ${reason}` : ''}`,
    )
    return 'failed'
  }
}

/** The notification as Apple reads it; `url` is read by the app on a tap. */
function applePayload(payload: PushPayload) {
  return {
    aps: {
      alert: {
        title: payload.title,
        ...(payload.body ? { body: payload.body } : {}),
      },
      sound: 'default',
      ...(payload.badge === undefined ? {} : { badge: payload.badge }),
    },
    url: payload.url,
  }
}
