import {
  base64URLStringToBuffer,
  bufferToBase64URLString,
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from '@simplewebauthn/browser'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import {
  invitationSignUpControllerAccept,
  invitationSignUpControllerPasskeyOptions,
  passkeysControllerAuthenticate,
  passkeysControllerAuthenticationOptions,
  passkeysControllerList,
  passkeysControllerRegister,
  passkeysControllerRegistrationOptions,
  userKeysControllerPasskeyOptions,
  userKeysControllerProtectWithPasskey,
} from '#/api'
import type { PasskeyDto } from '#/api/types.gen'
import { rateLimitMessage } from '#/lib/api-errors'
import { REAUTH_API_MESSAGE } from '#/lib/reauth'
import { getMovedItem } from '#/lib/legacy-storage'

/**
 * Passkeys (WebAuthn) on the web side: the browser ceremony with
 * `@simplewebauthn/browser`, framed by the API's options and verification.
 * Every outcome is a plain result (never a throw) carrying a French message.
 */

export type PasskeyResult<T = void> =
  | { status: 'ok'; data: T }
  /** The user closed the passkey sheet, or a newer ceremony replaced this one. */
  | { status: 'cancelled' }
  /** Adding a passkey needs a password or passkey sign-in within 5 minutes. */
  | { status: 'reauth' }
  | { status: 'error'; message: string }

const ERROR_MESSAGE = 'La passkey n’a pas pu être utilisée. Réessayez.'
const NETWORK_MESSAGE =
  'Connexion impossible. Vérifiez votre réseau et réessayez.'

/** WebAuthn API present (always false during SSR). */
export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && browserSupportsWebAuthn()
}

/** The browser can offer passkeys from the email field (conditional UI). */
export async function passkeyAutofillSupported(): Promise<boolean> {
  if (!passkeysSupported()) return false
  return browserSupportsWebAuthnAutofill().catch(() => false)
}

/** This device can create a passkey with Face ID, Touch ID or Windows Hello. */
export async function platformPasskeyAvailable(): Promise<boolean> {
  if (!passkeysSupported()) return false
  return platformAuthenticatorIsAvailable().catch(() => false)
}

/** Stops a pending ceremony (e.g. the autofill one when leaving the page). */
export function cancelPasskeyCeremony(): void {
  WebAuthnAbortService.cancelCeremony()
}

/** A name for a new passkey from the device, editable afterwards. */
export function defaultPasskeyName(
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): string {
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/iPad/.test(userAgent)) return 'iPad'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'Mac'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/Linux/.test(userAgent)) return 'Linux'
  return 'Passkey'
}

/**
 * The API asks every passkey ceremony for a WebAuthn PRF output (#745): the
 * output opens the user's data key on the server. Its input comes as
 * base64url and the browser wants bytes.
 */
function withPrfInput<T extends object>(options: T): T {
  const extensions = (options as { extensions?: Record<string, unknown> })
    .extensions
  const prf = extensions?.prf as { eval?: { first?: unknown } } | undefined
  const first = prf?.eval?.first
  if (typeof first !== 'string') return options
  return {
    ...options,
    extensions: {
      ...extensions,
      prf: { eval: { first: new Uint8Array(base64URLStringToBuffer(first)) } },
    },
  }
}

/**
 * The PRF output the browser gave, as base64url, taken out of the response:
 * JSON would drop its bytes anyway. Undefined where the browser or the
 * passkey does not support PRF (the data key then stays locked).
 */
function takePrfOutput(response: {
  clientExtensionResults?: unknown
}): string | undefined {
  const results = response.clientExtensionResults as
    | { prf?: { results?: { first?: unknown } } }
    | undefined
  const first = results?.prf?.results?.first
  if (results?.prf) delete results.prf
  if (first instanceof ArrayBuffer) return bufferToBase64URLString(first)
  if (ArrayBuffer.isView(first)) {
    return bufferToBase64URLString(
      first.buffer.slice(
        first.byteOffset,
        first.byteOffset + first.byteLength,
      ) as ArrayBuffer,
    )
  }
  return undefined
}

/** A dismissed passkey sheet or an aborted ceremony is not an error. */
function isCancellation(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const code = (error as { code?: unknown }).code
  return (
    error.name === 'NotAllowedError' ||
    error.name === 'AbortError' ||
    code === 'ERROR_CEREMONY_ABORTED'
  )
}

interface ClientResult<T> {
  data?: T
  error?: unknown
  response?: Response
}

/** A network failure becomes a result without a response. */
function settled<T>(call: Promise<ClientResult<T>>): Promise<ClientResult<T>> {
  return call.catch((): ClientResult<T> => ({}))
}

function apiMessages(error: unknown): string[] {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? error.message
      : undefined
  if (typeof message === 'string') return [message]
  return Array.isArray(message)
    ? message.filter((m): m is string => typeof m === 'string')
    : []
}

function failure(result: ClientResult<unknown>, fallback: string) {
  const status = result.response?.status
  if (status === undefined)
    return { status: 'error', message: NETWORK_MESSAGE } as const
  if (status === 429) {
    return {
      status: 'error',
      message: rateLimitMessage(result.response),
    } as const
  }
  if (
    status === 403 &&
    apiMessages(result.error).includes(REAUTH_API_MESSAGE)
  ) {
    return { status: 'reauth' } as const
  }
  return { status: 'error', message: fallback } as const
}

/**
 * Signs in with a discoverable passkey; on success the API has set the session
 * cookies. With `autofill`, the browser offers the passkey from the field with
 * `autocomplete="… webauthn"` and the promise waits until the user picks one
 * (or the ceremony is cancelled).
 */
export async function signInWithPasskey({
  autofill = false,
}: { autofill?: boolean } = {}): Promise<PasskeyResult> {
  const options = await settled(
    passkeysControllerAuthenticationOptions({ throwOnError: false }),
  )
  if (!options.response?.ok || !options.data) {
    return failure(options, ERROR_MESSAGE)
  }

  let response: Awaited<ReturnType<typeof startAuthentication>>
  try {
    response = await startAuthentication({
      optionsJSON: withPrfInput(
        options.data as unknown as PublicKeyCredentialRequestOptionsJSON,
      ),
      useBrowserAutofill: autofill,
    })
  } catch (error) {
    // The autofill ceremony runs unasked in the background: a browser that
    // can't hold it (no authenticator, a refused conditional request) is not
    // an error to show; the Face ID button still reports its own (#543).
    return autofill || isCancellation(error)
      ? { status: 'cancelled' }
      : { status: 'error', message: ERROR_MESSAGE }
  }

  const verified = await settled(
    passkeysControllerAuthenticate({
      body: {
        prf: takePrfOutput(response),
        response: response as unknown as Record<string, unknown>,
      },
      throwOnError: false,
    }),
  )
  if (!verified.response?.ok) {
    return failure(
      verified,
      'Cette passkey n’est pas reconnue. Utilisez une autre passkey ou votre mot de passe.',
    )
  }
  return { status: 'ok', data: undefined }
}

/** Creates a passkey on this device and saves it on the account. */
export async function addPasskey(
  name: string,
): Promise<PasskeyResult<PasskeyDto>> {
  const options = await settled(
    passkeysControllerRegistrationOptions({ throwOnError: false }),
  )
  if (!options.response?.ok || !options.data) {
    return failure(options, 'Impossible d’ajouter une passkey. Réessayez.')
  }

  let response: Awaited<ReturnType<typeof startRegistration>>
  try {
    response = await startRegistration({
      optionsJSON: withPrfInput(
        options.data as unknown as PublicKeyCredentialCreationOptionsJSON,
      ),
    })
  } catch (error) {
    if (isCancellation(error)) return { status: 'cancelled' }
    const code = (error as { code?: unknown }).code
    return {
      status: 'error',
      message:
        code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
          ? 'Cet appareil a déjà une passkey pour ce compte.'
          : 'La passkey n’a pas pu être créée. Réessayez.',
    }
  }

  const saved = await settled(
    passkeysControllerRegister({
      body: {
        prf: takePrfOutput(response),
        response: response as unknown as Record<string, unknown>,
        name,
      },
      throwOnError: false,
    }),
  )
  if (!saved.response?.ok || !saved.data) {
    return failure(saved, 'La passkey n’a pas pu être enregistrée. Réessayez.')
  }
  return { status: 'ok', data: saved.data }
}

/**
 * Finishes an invited account with a passkey only (#546): creates it on this
 * device for the invited user, then the API checks it, spends the code and
 * signs in (session cookies set) in one go.
 */
export async function acceptInvitationWithPasskey(
  code: string,
  name: string,
): Promise<PasskeyResult> {
  const options = await settled(
    invitationSignUpControllerPasskeyOptions({
      body: { code },
      throwOnError: false,
    }),
  )
  if (!options.response?.ok || !options.data) {
    return failure(options, INVITATION_MESSAGE)
  }

  let response: Awaited<ReturnType<typeof startRegistration>>
  try {
    response = await startRegistration({
      optionsJSON: withPrfInput(
        options.data as unknown as PublicKeyCredentialCreationOptionsJSON,
      ),
    })
  } catch (error) {
    if (isCancellation(error)) return { status: 'cancelled' }
    return {
      status: 'error',
      message: 'La passkey n’a pas pu être créée. Réessayez.',
    }
  }

  const accepted = await settled(
    invitationSignUpControllerAccept({
      body: {
        code,
        name,
        prf: takePrfOutput(response),
        passkey: response as unknown as Record<string, unknown>,
        passkeyName: defaultPasskeyName(),
      },
      throwOnError: false,
    }),
  )
  if (!accepted.response?.ok) return failure(accepted, INVITATION_MESSAGE)
  return { status: 'ok', data: undefined }
}

/**
 * Lets this device's passkey open the data key (#745): one Face ID check of
 * the user's passkeys that do not open it yet, asking for their PRF output.
 * `unsupported` when the browser or the passkey gives none.
 */
export async function protectDataWithPasskey(): Promise<
  PasskeyResult | { status: 'unsupported' }
> {
  const options = await settled(
    userKeysControllerPasskeyOptions({ throwOnError: false }),
  )
  if (!options.response?.ok || !options.data) {
    return failure(options, ERROR_MESSAGE)
  }
  let response: Awaited<ReturnType<typeof startAuthentication>>
  try {
    response = await startAuthentication({
      optionsJSON: withPrfInput(
        options.data as unknown as PublicKeyCredentialRequestOptionsJSON,
      ),
    })
  } catch (error) {
    return isCancellation(error)
      ? { status: 'cancelled' }
      : { status: 'error', message: ERROR_MESSAGE }
  }
  const prf = takePrfOutput(response)
  if (!prf) return { status: 'unsupported' }
  const saved = await settled(
    userKeysControllerProtectWithPasskey({
      body: { prf, response: response as unknown as Record<string, unknown> },
      throwOnError: false,
    }),
  )
  if (!saved.response?.ok) return failure(saved, ERROR_MESSAGE)
  return { status: 'ok', data: undefined }
}

const INVITATION_MESSAGE =
  'Le compte n’a pas pu être créé. Le lien a peut-être expiré : demandez-en un nouveau.'

/** The owner's passkeys, or null when they could not be loaded. */
export async function listPasskeys(): Promise<PasskeyDto[] | null> {
  const result = await settled(passkeysControllerList({ throwOnError: false }))
  return result.response?.ok && result.data ? result.data : null
}

const OFFER_DISMISSED_KEY = 'capi.passkey-offer-dismissed-at'
const OFFER_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

/** Remembers "Plus tard" on this device for 30 days. */
export function dismissPasskeyOffer(now = Date.now()): void {
  try {
    localStorage.setItem(OFFER_DISMISSED_KEY, String(now))
  } catch {
    // Private mode or blocked storage: the offer simply comes back.
  }
}

function offerSnoozed(now: number): boolean {
  try {
    const at = Number(
      getMovedItem(OFFER_DISMISSED_KEY, 'finances.passkey-offer-dismissed-at'),
    )
    return Number.isFinite(at) && at > 0 && now - at < OFFER_SNOOZE_MS
  } catch {
    return false
  }
}

/**
 * After a password sign-in: offer to add a passkey when this device can create
 * one, the account has none and the offer was not put off recently.
 */
export async function shouldOfferPasskey(now = Date.now()): Promise<boolean> {
  if (offerSnoozed(now) || !(await platformPasskeyAvailable())) return false
  const passkeys = await listPasskeys()
  return passkeys !== null && passkeys.length === 0
}
