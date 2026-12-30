import type { AdminElsewhere as AdminRefusal } from '@capi/shared/admin-site'
import { router } from 'expo-router'
import { useState } from 'react'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { AdminElsewhere } from '#/auth/AdminElsewhere'
import { AuthFrame } from '#/auth/AuthFrame'
import type { GoogleStep } from '#/auth/google-answer'
import { GoogleOpen } from '#/auth/GoogleOpen'
import { SecondStep } from '#/auth/SecondStep'
import { SignInForm } from '#/auth/SignInForm'
import { haptic } from '#/lib/haptics'
import { signedIn } from '#/lib/queries'
import { TextLink } from '#/ui/TextLink'

/**
 * Where the sign-in is: the password, its second step, back from Google, or
 * the admin account, which opens elsewhere.
 */
type Step =
  | { at: 'password'; expired: boolean }
  | { at: 'second'; challenge: SecondFactorChallengeDto }
  | { at: 'google'; step: GoogleStep }
  | { at: 'admin'; refusal: AdminRefusal }

async function enter() {
  haptic.done()
  await signedIn()
}

/** The web app's ways in, but the passkeys (#1351): same routes, same cookies. */
export default function SignIn() {
  const [now, setNow] = useState<Step>({ at: 'password', expired: false })
  const restart = () => setNow({ at: 'password', expired: true })

  if (now.at === 'second')
    return (
      <AuthFrame>
        <SecondStep
          challenge={now.challenge}
          onSignedIn={enter}
          onRestart={restart}
        />
      </AuthFrame>
    )
  if (now.at === 'google')
    return (
      <AuthFrame title="Ouvrir mes données">
        <GoogleOpen step={now.step} onSignedIn={enter} onRestart={restart} />
      </AuthFrame>
    )
  if (now.at === 'admin')
    return (
      <AuthFrame bare>
        <AdminElsewhere
          {...now.refusal}
          onBack={() => setNow({ at: 'password', expired: false })}
        />
      </AuthFrame>
    )
  return (
    <AuthFrame
      bare
      foot={
        <>
          <TextLink
            label="Mot de passe oublié ?"
            onPress={() => router.push('/oubli')}
          />
          <TextLink
            label="J’ai une invitation"
            onPress={() => router.push('/inscription')}
          />
        </>
      }
    >
      <SignInForm
        expired={now.expired}
        onSignedIn={enter}
        onSecondStep={(challenge) => setNow({ at: 'second', challenge })}
        onGoogle={(step) => setNow({ at: 'google', step })}
        onAdmin={(refusal) => setNow({ at: 'admin', refusal })}
      />
    </AuthFrame>
  )
}
