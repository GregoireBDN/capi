import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  type CallbackOutcome,
  challengeOf,
  type FlowClaims,
  randomToken,
  sameText,
} from './flow'
import { OIDC_FETCH, OIDC_FETCH_TIMEOUT_MS, type OidcFetch } from './providers'

/** How long a picture waits for the screen that asked for it. */
export const PHOTO_OFFER_TTL_SECONDS = 5 * 60
/** The largest picture read from the provider. */
export const PHOTO_OFFER_MAX_BYTES = 1024 * 1024
/** As many pictures may wait at once: each one costs a real trip to the provider. */
const OFFERS_MAX = 200
/** The side asked of Google, in pixels: enough for the 256 px kept. */
const ASKED_SIDE = 512

const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

interface Offer {
  /** The picture as a `data:` address, as the provider gave it. */
  image: string
  /** The phone app's: the SHA-256 of the secret it keeps. */
  app?: string
  until: number
}

/**
 * The address of the picture, if it is one of Google's own picture hosts
 * over https, asked at {@link ASKED_SIDE} px; null otherwise. The API
 * fetches nothing else on a token's word.
 */
export function googlePictureUrl(picture: string | undefined): string | null {
  if (!picture || picture.length > 2048) return null
  let url: URL
  try {
    url = new URL(picture)
  } catch {
    return null
  }
  if (
    url.protocol !== 'https:' ||
    url.port !== '' ||
    url.username !== '' ||
    url.password !== '' ||
    !url.hostname.endsWith('.googleusercontent.com')
  )
    return null
  // Google sizes its pictures by the address's ending (`=s96-c`).
  const sized = /=s\d+(-c)?$/.test(url.pathname)
    ? url.pathname.replace(/=s\d+(-c)?$/, `=s${ASKED_SIDE}-c`)
    : url.pathname
  return `https://${url.hostname}${sized}`
}

/**
 * The provider's picture, offered as the account's photo (#1580, the
 * owner's « seulement sur demande »): asked by its own trip (scope `openid
 * profile`), never at sign-in. The picture is read once from the provider's
 * picture host and waits here, in memory, for the screen that asked: the
 * user cuts it and saves it like any other. Nothing else of the profile is
 * read, kept or logged: no name, no email, no token, not the address.
 */
@Injectable()
export class PhotoOffers {
  private readonly logger = new Logger(PhotoOffers.name)
  /** By user id (the web's trip) or by step (the phone app's). */
  private readonly offers = new Map<string, Offer>()

  constructor(@Inject(OIDC_FETCH) private readonly fetchFn: OidcFetch) {}

  /**
   * Back from the provider with its picture's address: reads it and keeps it
   * for the account that started the trip (the web) or under a step (the
   * phone app). Null when there is no picture to offer.
   */
  async afterProvider(
    flow: FlowClaims,
    picture: string | undefined,
  ): Promise<CallbackOutcome | null> {
    const image = await this.read(picture)
    if (!image) return null
    if (flow.intent === 'app_photo' && flow.app) {
      const step = randomToken()
      this.keep(`step:${step}`, { image, app: flow.app })
      return { kind: 'photo_step', step }
    }
    if (flow.intent === 'photo' && flow.uid && flow.back) {
      this.keep(`user:${flow.uid}`, { image })
      return { kind: 'photo', back: flow.back }
    }
    return null
  }

  /**
   * The picture waiting for this user, handed out once: the web's by its
   * session alone, the phone app's with the step it came back with and the
   * secret it started with.
   */
  take(
    userId: string,
    app?: { step: string; verifier: string },
  ): string | null {
    const key = app ? `step:${app.step}` : `user:${userId}`
    const offer = this.offers.get(key)
    if (!offer || offer.until <= Date.now()) return null
    if (app && !(offer.app && sameText(offer.app, challengeOf(app.verifier))))
      return null
    this.offers.delete(key)
    return offer.image
  }

  private keep(key: string, offer: Omit<Offer, 'until'>): void {
    const now = Date.now()
    for (const [old, { until }] of this.offers)
      if (until <= now) this.offers.delete(old)
    // The oldest goes first: a Map keeps the order things were put in.
    while (this.offers.size >= OFFERS_MAX) {
      const oldest = this.offers.keys().next().value
      if (oldest === undefined) break
      this.offers.delete(oldest)
    }
    this.offers.delete(key)
    this.offers.set(key, {
      ...offer,
      until: now + PHOTO_OFFER_TTL_SECONDS * 1000,
    })
  }

  /** The picture as a `data:` address, or null; logs a fixed reason only. */
  private async read(picture: string | undefined): Promise<string | null> {
    const url = googlePictureUrl(picture)
    if (!url) return this.refused('no picture')
    try {
      const response = await this.fetchFn(url, {
        // The picture host answers itself: a redirect is not followed.
        redirect: 'error',
        signal: AbortSignal.timeout(OIDC_FETCH_TIMEOUT_MS),
      })
      if (!response.ok) return this.refused('picture unavailable')
      const type = (response.headers.get('content-type') ?? '')
        .split(';')[0]
        ?.trim()
        .toLowerCase()
      if (!type || !PICTURE_TYPES.includes(type))
        return this.refused('picture type')
      const declared = Number(response.headers.get('content-length') ?? 0)
      if (declared > PHOTO_OFFER_MAX_BYTES) return this.refused('picture size')
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length === 0 || bytes.length > PHOTO_OFFER_MAX_BYTES)
        return this.refused('picture size')
      return `data:${type};base64,${bytes.toString('base64')}`
    } catch {
      return this.refused('picture unavailable')
    }
  }

  private refused(reason: string): null {
    this.logger.warn(`Outside photo not offered: ${reason}`)
    return null
  }
}
