import { Section, Text } from '@react-email/components'
import { EmailLayout } from '#/email/layout'

interface SignInCodeEmailProps {
  code: string
}

const codeBlock = { textAlign: 'center' as const, margin: '8px 0 4px' }
const codeText = {
  fontSize: '34px',
  fontWeight: 700,
  letterSpacing: '0.3em',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  margin: 0,
}

/**
 * The second step of a password sign-in (#566): six digits, ten minutes.
 * The code alone, big, nothing to click: a link would sign in whoever holds
 * the mailbox.
 */
export function SignInCodeEmail({ code }: SignInCodeEmailProps) {
  return (
    <EmailLayout
      preview={`Votre code de connexion : ${code}`}
      title="Votre code de connexion"
      subtitle="À taper dans Capi, valable 10 minutes."
      footnote="Pas vous ? Quelqu’un connaît votre mot de passe : changez-le dans Réglages › Sécurité."
    >
      <Section style={codeBlock}>
        <Text className="c-fg" style={codeText}>
          {code}
        </Text>
      </Section>
    </EmailLayout>
  )
}
