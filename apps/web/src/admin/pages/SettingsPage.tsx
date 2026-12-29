import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { EmailsSheet, emailStatusQuery } from '#/components/admin-users'
import {
  SettingsButtonRow,
  SettingsGroup,
  SettingsLinkRow,
  SignOutRow,
  ThemeChoice,
} from '#/components/settings'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { ClaudeReadsRow } from '../feedback/ClaudeReadsRow'
import { ADMIN_PAGES } from '../paths'
import { Page } from './parts'

const THEME_ID = 'admin-theme'

/** Réglages (#1682): the emails, his own account and sign-in, the theme. */
export function SettingsPage() {
  const emails = useQuery(emailStatusQuery).data
  const [emailsOpen, setEmailsOpen] = useState(false)
  return (
    <Page page={ADMIN_PAGES.settings}>
      <SettingsGroup label="Capi">
        <SettingsButtonRow
          tile={{ glyph: 'envelope-simple', tone: 'blue' }}
          title="Emails"
          value={
            emails && {
              words: emails.configured ? 'Marchent' : 'Pas réglés',
              warn: !emails.configured,
            }
          }
          opens
          onClick={() => setEmailsOpen(true)}
        />
        <SettingsLinkRow
          to={ROUTES.settingsAccount}
          glyph="user"
          tone="violet"
          title="Compte"
        />
        <SettingsLinkRow
          to={ROUTES.settingsSecurity}
          glyph="shield-check"
          tone="green"
          title="Sécurité"
        />
        <ClaudeReadsRow />
      </SettingsGroup>
      <section aria-labelledby={THEME_ID}>
        <SectionTitle id={THEME_ID} title="Thème" />
        <ThemeChoice labelledBy={THEME_ID} />
      </section>
      <SignOutRow />
      <EmailsSheet open={emailsOpen} onOpenChange={setEmailsOpen} />
    </Page>
  )
}
