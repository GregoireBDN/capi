import { useEffect, useState } from 'react'
import type { UserDto } from '#/api/types.gen'
import { SettingsIcon } from 'lucide-react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { isAdminAccount } from '#/lib/admin-account'
import { useModuleOn } from '#/lib/modules'
import { isStandalone } from '#/lib/pwa/browser'
import { ROUTES } from '#/lib/routes'
import { PhoneSignOut } from './PhoneAccountSettings'
import { SETTINGS_ICONS } from './settings-icons'
import { SettingsLinkRow, SettingsSection } from './SettingsList'

/**
 * Réglages (#300, then « B · Icône seule »): titled sections, one colour
 * per section, each setting in its own card with its icon and its name only; what it holds is on the
 * screen it opens. On a computer the theme and « Se déconnecter » are in
 * the account menu (`AccountMenu`, the header's avatar, #386); a phone has
 * no avatar since #714 and finds them here (both `md:hidden`).
 */
export function SettingsPage({ user }: { user: UserDto }) {
  // The admin account holds no money (#704): its account, its security and
  // the users, nothing that reads data.
  const admin = isAdminAccount(user)
  const fuel = useModuleOn('fuel')
  // Read after hydration: the server cannot tell.
  const [standalone, setStandalone] = useState(true)
  useEffect(() => setStandalone(isStandalone()), [])

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Réglages"
        leading={<PageTile icon={<SettingsIcon />} />}
      />

      <div className="space-y-7">
        <SettingsSection title="Moi">
          <SettingsLinkRow
            to={ROUTES.settingsAccount}
            icon={SETTINGS_ICONS[ROUTES.settingsAccount]}
            tone="primary"
            title="Compte"
          />
          <SettingsLinkRow
            to={ROUTES.settingsSecurity}
            icon={SETTINGS_ICONS[ROUTES.settingsSecurity]}
            tone="primary"
            title="Sécurité"
          />
          {/* Every notification, this device, quiet hours (#721, #722);
              none for the admin account, which holds no money (#704). */}
          {!admin && (
            <SettingsLinkRow
              to={ROUTES.settingsNotifications}
              icon={SETTINGS_ICONS[ROUTES.settingsNotifications]}
              tone="primary"
              title="Notifications"
            />
          )}
          <SettingsLinkRow
            to={ROUTES.settingsAppearance}
            icon={SETTINGS_ICONS[ROUTES.settingsAppearance]}
            tone="primary"
            title="Apparence"
          />
        </SettingsSection>

        {/* What each user switches on and off (ADR 0013, #981); the
            admin account has no modules. */}
        {!admin && (
          <SettingsSection title="Mon Capi">
            <SettingsLinkRow
              to={ROUTES.settingsModules}
              icon={SETTINGS_ICONS[ROUTES.settingsModules]}
              tone="info"
              title="Modules"
            />
            {/* The iPhone shortcut: Apple Pay and Siri (#1018). */}
            <SettingsLinkRow
              to={ROUTES.settingsCapture}
              icon={SETTINGS_ICONS[ROUTES.settingsCapture]}
              tone="info"
              title="Saisie automatique"
            />
          </SettingsSection>
        )}

        {!admin && (
          <SettingsSection title="Classement">
            <SettingsLinkRow
              to={ROUTES.categories}
              icon={SETTINGS_ICONS[ROUTES.categories]}
              tone="warning"
              title="Catégories"
            />
            <SettingsLinkRow
              to={ROUTES.rules}
              icon={SETTINGS_ICONS[ROUTES.rules]}
              tone="warning"
              title="Règles"
            />
            <SettingsLinkRow
              to={ROUTES.settingsContacts}
              icon={SETTINGS_ICONS[ROUTES.settingsContacts]}
              tone="warning"
              title="Contacts"
            />
            {/* The fuel shared with someone (#963), when its module is on. */}
            {fuel && (
              <SettingsLinkRow
                to={ROUTES.settingsCars}
                icon={SETTINGS_ICONS[ROUTES.settingsCars]}
                tone="warning"
                title="Voitures"
              />
            )}
          </SettingsSection>
        )}

        {admin && (
          <SettingsSection title="Administration">
            <SettingsLinkRow
              to={ROUTES.settingsUsers}
              icon={SETTINGS_ICONS[ROUTES.settingsUsers]}
              tone="success"
              title="Utilisateurs"
            />
          </SettingsSection>
        )}

        {/* In a browser tab only: from the installed app it means
            nothing (#539). */}
        {!standalone && (
          <SettingsSection title="Application">
            <SettingsLinkRow
              to={ROUTES.settingsInstall}
              icon={SETTINGS_ICONS[ROUTES.settingsInstall]}
              tone="info"
              title="Installer l’app"
            />
          </SettingsSection>
        )}

        {!admin && (
          <SettingsSection title="Données">
            <SettingsLinkRow
              to={ROUTES.settingsData}
              icon={SETTINGS_ICONS[ROUTES.settingsData]}
              tone="violet"
              title="Mes données"
            />
            <SettingsLinkRow
              to={ROUTES.settingsPrivacy}
              icon={SETTINGS_ICONS[ROUTES.settingsPrivacy]}
              tone="violet"
              title="Vos données ici"
            />
          </SettingsSection>
        )}

        <SettingsSection className="md:hidden">
          <PhoneSignOut />
        </SettingsSection>

        {/* Deleting the account is reached from Compte. */}
      </div>
    </div>
  )
}
