import { Injectable, Logger } from '@nestjs/common'
import { recordSecuritySignal } from '#/monitoring'

/**
 * What changed about how someone gets into their account (#726): a sign-in
 * from a device never seen before, a passkey added or removed, the password
 * changed or reset, an access token created or a remote MCP connection
 * approved. Only the coarse device name (`describeDevice`), never an id,
 * an address or a token.
 */
export type SecurityEvent =
  | { kind: 'new_sign_in'; device: string | null }
  | { kind: 'passkey_added' }
  | { kind: 'passkey_removed' }
  // #566: the authenticator app and the recovery codes.
  | { kind: 'totp_added' }
  | { kind: 'totp_removed' }
  | { kind: 'recovery_codes_renewed' }
  | { kind: 'recovery_code_used' }
  | { kind: 'password_changed' }
  // #896: a Google account linked or unlinked.
  | { kind: 'google_linked' }
  | { kind: 'google_unlinked' }
  | { kind: 'access_token_created' }
  | { kind: 'connection_approved' }

export type SecurityListener = (
  userId: string,
  event: SecurityEvent,
) => Promise<void>

/** Which step of a sign-in was wrong (#1523). */
export type SignInFailure = 'password' | 'second_step'

export type SignInFailureListener = (
  userId: string,
  step: SignInFailure,
) => Promise<void>

/**
 * Where the auth code tells what happened (#726) and the notifications
 * listen (`SecurityNotices`), so that auth needs nothing of them. `emit`
 * never waits nor fails: the sign-in or the change goes on whatever the
 * notification does, and a listener's failure is logged by its class only.
 */
@Injectable()
export class SecurityEvents {
  private readonly logger = new Logger(SecurityEvents.name)
  private readonly listeners: SecurityListener[] = []
  private readonly failureListeners: SignInFailureListener[] = []
  private readonly pending = new Set<Promise<void>>()

  listen(listener: SecurityListener): void {
    this.listeners.push(listener)
  }

  emit(userId: string, event: SecurityEvent): void {
    // Counted for the owner's security alerts (#570), the kind only.
    if (event.kind !== 'new_sign_in') recordSecuritySignal('access_changed')
    for (const listener of this.listeners)
      this.tell(event.kind, () => listener(userId, event))
  }

  /** Who counts the sign-ins that fail (the testers' counters, #1523). */
  listenToFailures(listener: SignInFailureListener): void {
    this.failureListeners.push(listener)
  }

  /**
   * A known account's sign-in failed. Not a `SecurityEvent`: its owner is
   * told by email once it is locked (#565), never at each wrong password.
   */
  signInFailed(userId: string, step: SignInFailure): void {
    for (const listener of this.failureListeners)
      this.tell('sign_in_failed', () => listener(userId, step))
  }

  private tell(kind: string, run: () => Promise<void>): void {
    const told: Promise<void> = Promise.resolve()
      .then(run)
      .catch((error: unknown) => {
        const name = error instanceof Error ? error.name : 'unknown'
        this.logger.warn(`Security notice ${kind} failed (${name})`)
      })
      .finally(() => this.pending.delete(told))
    this.pending.add(told)
  }

  /** Waits for what was emitted so far (specs, shutdown). */
  async settled(): Promise<void> {
    while (this.pending.size > 0) await Promise.all([...this.pending])
  }
}
