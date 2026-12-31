import { EmailCode, EmailLayout, EmailNote } from '#/email/layout'

interface SignInCodeEmailProps {
  code: string
}

/**
 * The second step of a password sign-in (#566): six digits, ten minutes.
 * The code alone, big, nothing to click: a link would sign in whoever holds
 * the mailbox.
 */
export function SignInCodeEmail({ code }: SignInCodeEmailProps) {
  return (
    <EmailLayout
      preview={`Ton code de connexion : ${code}`}
      eyebrow="Connexion"
      title="Ton code"
      lead="À taper dans Capi, dans les 10 minutes."
      hero={<EmailCode code={code} />}
    >
      <EmailNote>
        Pas toi ? Quelqu’un connaît ton mot de passe : change-le dans Réglages ›
        Sécurité.
      </EmailNote>
    </EmailLayout>
  )
}
