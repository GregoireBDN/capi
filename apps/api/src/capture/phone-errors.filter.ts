import {
  ArgumentsHost,
  Catch,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common'
import { AllExceptionsFilter } from '#/common/filters/all-exceptions.filter'

/** What the « Capi » shortcut shows when its key is refused (#1018). */
export const PHONE_KEY_ERRORS = {
  UNAUTHORIZED:
    'Clé de capture refusée : révoquée ou expirée. Créez-en une dans Capi, Réglages › Saisie automatique, puis réinstallez le raccourci.',
  FORBIDDEN: 'Cette clé ne peut pas noter de paiement.',
} as const

/**
 * The phone route's refusals in French (#1018): the shortcut shows the
 * error's message as is, and a revoked key must say so plainly. Everything
 * else goes through the app's one error envelope unchanged.
 */
@Catch()
export class PhoneErrorsFilter extends AllExceptionsFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof UnauthorizedException) {
      super.catch(new UnauthorizedException(PHONE_KEY_ERRORS.UNAUTHORIZED), host)
    } else if (exception instanceof ForbiddenException) {
      super.catch(new ForbiddenException(PHONE_KEY_ERRORS.FORBIDDEN), host)
    } else super.catch(exception, host)
  }
}
