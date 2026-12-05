import { EmailButton, EmailLayout } from '#/email/layout'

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
      preview="Trop d'essais de mot de passe sur votre compte Capi"
      title="Compte bloqué 15 min"
      subtitle="Trop de mauvais mots de passe. Ce lien le débloque."
      footnote="Pas vous ? Changez-le quand même."
    >
      <EmailButton href={resetUrl} note="Valable 1 heure.">
        Changer le mot de passe
      </EmailButton>
    </EmailLayout>
  )
}
