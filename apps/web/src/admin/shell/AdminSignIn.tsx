import { Button } from '@capi/ui'
import { useState } from 'react'
import {
  AuthFooter,
  AuthFrame,
  AuthPanel,
  ForgotForm,
  LoginForm,
  PasskeyOffer,
} from '#/components/auth'
import { AdminBrand } from './AdminMark'

/**
 * The admin site's sign-in (#1682): Capi's own forms under the admin's mark.
 * No sign-up, no Google (ADR 0012), no demo account.
 */
export function AdminSignIn() {
  const [mode, setMode] = useState<'login' | 'forgot' | 'passkey'>('login')
  if (mode === 'passkey')
    return (
      <AuthFrame brand={false}>
        <PasskeyOffer />
      </AuthFrame>
    )
  const forgot = mode === 'forgot'
  return (
    <AuthFrame brand={false}>
      <AdminBrand size="page" />
      <AuthPanel title={forgot ? 'Mot de passe oublié' : undefined}>
        {forgot ? (
          <ForgotForm />
        ) : (
          <LoginForm
            onSwitchToForgot={() => setMode('forgot')}
            onPasskeyOffer={() => setMode('passkey')}
          />
        )}
      </AuthPanel>
      {forgot && (
        <AuthFooter>
          <Button
            type="button"
            variant="secondary"
            link
            size="xs"
            onClick={() => setMode('login')}
          >
            Retour à la connexion
          </Button>
        </AuthFooter>
      )}
    </AuthFrame>
  )
}
