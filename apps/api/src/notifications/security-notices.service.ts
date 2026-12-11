import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import type { OidcProvider } from '#/auth/oidc/oidc.schema'
import { type SecurityEvent, SecurityEvents } from '#/auth/security-events'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
import type { NotificationMessage } from './notification-kinds'
import { isSafeNotificationText } from './notification-text'
import { NotificationsService } from './notifications.service'

const SECURITY_URL = '/settings/security'
const ACCESS_URL = '/settings/access'
/** The outside accounts' names, as their notifications say them. */
const PROVIDER_NAMES: Record<OidcProvider, string> = {
  google: 'Google',
  apple: 'Apple',
  microsoft: 'Microsoft',
}

/** What to do when it was not the owner. */
const NOT_YOU = 'Pas toi ? Réglages › Sécurité'

/** The notification kind (Réglages › Notifications) of each event. */
export const SECURITY_NOTIFICATION_KIND: Record<SecurityEvent['kind'], string> =
  {
    new_sign_in: 'security_new_sign_in',
    passkey_added: 'security_sign_in_changed',
    passkey_removed: 'security_sign_in_changed',
    password_changed: 'security_sign_in_changed',
    identity_linked: 'security_sign_in_changed',
    identity_unlinked: 'security_sign_in_changed',
    totp_added: 'security_sign_in_changed',
    totp_removed: 'security_sign_in_changed',
    recovery_codes_renewed: 'security_sign_in_changed',
    recovery_code_used: 'security_sign_in_changed',
    access_token_created: 'security_token_created',
    connection_approved: 'security_token_created',
  }

/** The notification of a security event; the device's coarse name at most. */
export function securityMessage(event: SecurityEvent): NotificationMessage {
  switch (event.kind) {
    case 'new_sign_in': {
      const device =
        event.device && isSafeNotificationText(event.device)
          ? event.device
          : null
      return {
        title: 'Nouvelle connexion',
        body: device ? `${device}\n${NOT_YOU}` : NOT_YOU,
        url: SECURITY_URL,
      }
    }
    case 'passkey_added':
      return {
        title: 'Une clé Face ID a été ajoutée',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'passkey_removed':
      return {
        title: 'Une clé Face ID a été retirée',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'totp_added':
      return {
        title: 'Un authentificateur a été ajouté',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'totp_removed':
      return {
        title: 'L’authentificateur a été retiré',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'recovery_codes_renewed':
      return {
        title: 'Nouveaux codes de récupération',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'recovery_code_used':
      return {
        title: 'Un code de récupération a servi',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'password_changed':
      return {
        title: 'Ton mot de passe a été changé',
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'identity_linked':
      return {
        title: `Un compte ${PROVIDER_NAMES[event.provider]} a été lié`,
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'identity_unlinked':
      return {
        title: `Le compte ${PROVIDER_NAMES[event.provider]} a été délié`,
        body: NOT_YOU,
        url: SECURITY_URL,
      }
    case 'access_token_created':
      return {
        title: 'Un jeton d’accès a été créé',
        body: 'Pas toi ? Réglages › Accès',
        url: ACCESS_URL,
      }
    case 'connection_approved':
      return {
        title: 'Une connexion MCP a été autorisée',
        body: 'Pas toi ? Réglages › Accès',
        url: ACCESS_URL,
      }
  }
}

/**
 * Tells the owner, at once, what changed about getting into their account
 * (#726): the « Sécurité » kinds, locked on (at least by email). Runs as
 * that user in a transaction of its own (`asOwner`), outside the request
 * that emitted it, so the sign-in or the change never waits for it. An admin
 * account (#704) holds no private row, so no notification either.
 */
@Injectable()
export class SecurityNotices implements OnModuleInit {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
    @Inject(SecurityEvents) private readonly events: SecurityEvents,
  ) {}

  onModuleInit(): void {
    this.events.listen((userId, event) => this.tell(userId, event))
  }

  async tell(userId: string, event: SecurityEvent): Promise<void> {
    await outsideOwnerScope(async () => {
      const [user] = await this.database.db
        .select({ role: usersTable.role })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
      if (!user || user.role === 'admin') return
      await this.database.asOwner(userId, () =>
        this.notifications.notify(
          SECURITY_NOTIFICATION_KIND[event.kind],
          securityMessage(event),
        ),
      )
    })
  }
}
