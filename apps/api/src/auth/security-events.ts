import { Injectable, Logger } from '@nestjs/common'
import type { OidcProvider } from '#/auth/oidc/oidc.schema'
import { recordSecuritySignal } from '#/monitoring/security-signals'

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
  // #896, #897: an outside account (Google, Apple…) linked or unlinked.
  | { kind: 'identity_linked'; provider: OidcProvider }
  | { kind: 'identity_unlinked'; provider: OidcProvider }
  | { kind: 'access_token_created' }
  | { kind: 'connection_approved' }

export type SecurityListener = (
  userId: string,
  event: SecurityEvent,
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
  private readonly pending = new Set<Promise<void>>()

  listen(listener: SecurityListener): void {
    this.listeners.push(listener)
  }

  emit(userId: string, event: SecurityEvent): void {
    // Counted for the owner's security alerts (#570), the kind only.
    if (event.kind !== 'new_sign_in') recordSecuritySignal('access_changed')
    for (const listener of this.listeners) {
      const told: Promise<void> = Promise.resolve()
        .then(() => listener(userId, event))
        .catch((error: unknown) => {
          const name = error instanceof Error ? error.name : 'unknown'
          this.logger.warn(`Security notice ${event.kind} failed (${name})`)
        })
        .finally(() => this.pending.delete(told))
      this.pending.add(told)
    }
  }

  /** Waits for what was emitted so far (specs, shutdown). */
  async settled(): Promise<void> {
    while (this.pending.size > 0) await Promise.all([...this.pending])
  }
}
