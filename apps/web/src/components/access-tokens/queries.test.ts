import { describe, expect, it } from 'vitest'
import { authorizationErrorMessage } from '#/components/oauth/queries'
import { ApiRequestError } from '#/lib/queries'
import { accessTokenErrorMessage } from './queries'

describe('a locked session making a token or a connection (#748)', () => {
  it.each([accessTokenErrorMessage, authorizationErrorMessage])(
    'says where to unlock the data key',
    (message) => {
      expect(message(new ApiRequestError(423, 'Data key locked'))).toBe(
        'Vos données sont verrouillées sur cet appareil. Déverrouillez-les dans Réglages › Sécurité › Code de secours, puis réessayez.',
      )
    },
  )
})
