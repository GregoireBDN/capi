import { PRIVACY_DETAIL } from '@capi/shared/privacy'
import { SettingsGroup, SettingsLinkRow } from '#/components/settings'
import { ROUTES } from '#/lib/routes'
import { DatabaseAccesses } from './DatabaseAccesses'
import { TesterNotice } from './TesterNotice'

/**
 * Under the cards (#1855): each time the database was opened (#743), the
 * testers' switch (#1523), the whole policy. The download and the deletion
 * have their own pages, Mes données and Compte.
 */
export function PrivacyRows() {
  return (
    <SettingsGroup label="Confidentialité">
      <DatabaseAccesses />
      <TesterNotice />
      <SettingsLinkRow
        to={ROUTES.privacyPolicy}
        glyph="file-text"
        tone="green"
        title={PRIVACY_DETAIL}
      />
    </SettingsGroup>
  )
}
