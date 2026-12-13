import {
  BellIcon,
  BlocksIcon,
  BotIcon,
  CarFrontIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  ListFilterIcon,
  ShieldCheckIcon,
  SunMoonIcon,
  TagsIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { UserDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { isAdminAccount } from '#/lib/admin-account'
import { ModuleGate, useModuleOn } from '#/lib/modules'
import { isStandalone } from '#/lib/pwa/browser'
import { ROUTES } from '#/lib/routes'
import { PhoneSignOut } from './PhoneAccountSettings'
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
      <PageHeader title="Réglages" />

      <div className="space-y-7">
        <SettingsSection title="Moi">
          <SettingsLinkRow
            to={ROUTES.settingsAccount}
            icon={UserIcon}
            tone="primary"
            title="Compte"
          />
          <SettingsLinkRow
            to={ROUTES.settingsSecurity}
            icon={ShieldCheckIcon}
            tone="primary"
            title="Sécurité"
          />
          {/* Every notification, this device, quiet hours (#721, #722);
              none for the admin account, which holds no money (#704). */}
          {!admin && (
            <SettingsLinkRow
              to={ROUTES.settingsNotifications}
              icon={BellIcon}
              tone="primary"
              title="Notifications"
            />
          )}
          <SettingsLinkRow
            to={ROUTES.settingsAppearance}
            icon={SunMoonIcon}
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
              icon={BlocksIcon}
              tone="info"
              title="Modules"
            />
          </SettingsSection>
        )}

        {!admin && (
          <SettingsSection title="Classement">
            <SettingsLinkRow
              to={ROUTES.categories}
              icon={TagsIcon}
              tone="warning"
              title="Catégories"
            />
            <SettingsLinkRow
              to={ROUTES.rules}
              icon={ListFilterIcon}
              tone="warning"
              title="Règles"
            />
            <SettingsLinkRow
              to={ROUTES.settingsContacts}
              icon={UsersIcon}
              tone="warning"
              title="Contacts"
            />
            {/* The fuel shared with someone (#963), when its module is on. */}
            {fuel && (
              <SettingsLinkRow
                to={ROUTES.settingsCars}
                icon={CarFrontIcon}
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
              icon={UsersRoundIcon}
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
              icon={DownloadIcon}
              tone="info"
              title="Installer l’app"
            />
          </SettingsSection>
        )}

        {!admin && (
          // No trace of AI while « Assistant IA » is off (#1053).
          <ModuleGate id="assistant">
            <SettingsSection title="Accès">
              <SettingsLinkRow
                to={ROUTES.settingsAccess}
                icon={BotIcon}
                tone="success"
                title="Claude et accès"
              />
            </SettingsSection>
          </ModuleGate>
        )}

        {!admin && (
          <SettingsSection title="Données">
            <SettingsLinkRow
              to={ROUTES.settingsData}
              icon={DatabaseIcon}
              tone="violet"
              title="Mes données"
            />
            <SettingsLinkRow
              to={ROUTES.settingsPrivacy}
              icon={EyeIcon}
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
