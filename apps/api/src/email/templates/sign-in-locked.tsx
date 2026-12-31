import { EmailButton, EmailLayout, EmailNote, EmailTimer } from '#/email/layout'

interface SignInLockedEmailProps {
  resetUrl: string
}

/**
 * Too many wrong passwords on the account (#565): password sign-in is locked
 * for a while; the link sets a new password and unlocks it at once (passkeys
 * were never locked). No address, IP or count: only what to do.
 */
export function SignInLockedEmail({ resetUrl }: SignInLockedEmailProps) {
  return (
    <EmailLayout
      preview="Trop de mauvais mots de passe sur ton compte Capi."
      eyebrow="Ton compte"
      title="Compte bloqué"
      lead="Trop de mauvais mots de passe. Change le tien pour le débloquer."
      hero={<EmailTimer>15:00</EmailTimer>}
    >
      <EmailButton href={resetUrl}>Changer mon mot de passe</EmailButton>
      <EmailNote>
        Dans 15&nbsp;min, il se débloque tout seul.
        <br />
        Pas toi ? Change-le quand même.
      </EmailNote>
    </EmailLayout>
  )
}
