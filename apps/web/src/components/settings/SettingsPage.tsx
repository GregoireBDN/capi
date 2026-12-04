import { useQuery } from '@tanstack/react-query'
import {
  BellIcon,
  BotIcon,
  DatabaseIcon,
  EyeIcon,
  ListFilterIcon,
  ShieldCheckIcon,
  TagsIcon,
  TriangleAlertIcon,
  UserIcon,
  UsersRoundIcon,
  UsersIcon,
} from 'lucide-react'
import type { UserDto } from '#/api/types.gen'
import { accessTokensQuery } from '#/components/access-tokens/queries'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { grantsQuery } from '#/components/oauth/queries'
import { contactsQuery } from '#/components/owed/queries'
import { adminUsersQuery } from '#/components/admin-users/queries'
import { notificationSettingsQuery } from '#/components/notifications/queries'
import { passkeysQuery } from '#/components/passkeys/queries'
import { rulesQuery } from '#/components/rules/queries'
import { sessionsQuery } from '#/components/sessions/queries'
import { categoriesQuery } from '#/lib/queries'
import { isAdminAccount } from '#/lib/admin-account'
import { ROUTES } from '#/lib/routes'
import { InstallSettings } from './InstallSettings'
import { PhoneSignOut, PhoneThemeSettings } from './PhoneAccountSettings'
import { SettingsGroup, SettingsLinkRow } from './SettingsList'
import {
  accessSummary,
  countLabel,
  notificationsSummary,
  securitySummary,
} from './settings-summary'

/**
 * Réglages (#300): one list of sections, like iOS Settings, each row with
 * its current state and opening its own screen. Replaces the former Profil
 * page, ten cards in one scroll. On a computer the theme and « Se
 * déconnecter » are in the account menu (`AccountMenu`, the header's
 * avatar, #386); a phone has no avatar since #714 and finds them here,
 * « Moi » on top of its Menu: « Apparence » under the account, « Se
 * déconnecter » above the danger zone (both `md:hidden`).
 */
export function SettingsPage({ user }: { user: UserDto }) {
  // The admin account holds no money (#704): its account, its security and
  // the users, nothing that reads data.
  const admin = isAdminAccount(user)
  const passkeys = useQuery(passkeysQuery)
  const sessions = useQuery(sessionsQuery)
  const categories = useQuery({ ...categoriesQuery, enabled: !admin })
  const rules = useQuery({ ...rulesQuery, enabled: !admin })
  const tokens = useQuery({ ...accessTokensQuery, enabled: !admin })
  const grants = useQuery({ ...grantsQuery, enabled: !admin })
  const contacts = useQuery({ ...contactsQuery(), enabled: !admin })
  const users = useQuery({ ...adminUsersQuery, enabled: admin })

  const notifications = useQuery({
    ...notificationSettingsQuery,
    enabled: !admin,
  })

  const activeCategories = categories.data?.filter((c) => !c.archivedAt)

  return (
    <div className="@container space-y-6">
      <PageHeader title="Réglages" />

      <div className="space-y-5">
        <SettingsGroup label="Compte et sécurité">
          <SettingsLinkRow
            to={ROUTES.settingsAccount}
            icon={UserIcon}
            tone="primary"
            title="Compte"
            state={user.name}
          />
          <SettingsLinkRow
            to={ROUTES.settingsSecurity}
            icon={ShieldCheckIcon}
            tone="success"
            title="Sécurité"
            state={securitySummary(
              passkeys.data?.length,
              sessions.data?.length,
            )}
          />
        </SettingsGroup>

        <PhoneThemeSettings />

        {!admin && (
          <SettingsGroup label="Classement">
            <SettingsLinkRow
              to={ROUTES.categories}
              icon={TagsIcon}
              tone="warning"
              title="Catégories"
              state={
                activeCategories
                  ? countLabel(
                      activeCategories.length,
                      'catégorie',
                      'catégories',
                      'Aucune catégorie',
                    )
                  : null
              }
            />
            <SettingsLinkRow
              to={ROUTES.rules}
              icon={ListFilterIcon}
              tone="warning"
              title="Règles"
              state={
                rules.data
                  ? countLabel(
                      rules.data.length,
                      'règle',
                      'règles',
                      'Aucune règle',
                    )
                  : null
              }
            />
            <SettingsLinkRow
              to={ROUTES.settingsContacts}
              icon={UsersIcon}
              tone="warning"
              title="Contacts"
              state={
                contacts.data
                  ? countLabel(
                      contacts.data.length,
                      'contact',
                      'contacts',
                      'Aucun contact',
                    )
                  : null
              }
            />
          </SettingsGroup>
        )}

        {!admin && (
          <SettingsGroup label="Accès">
            <SettingsLinkRow
              to={ROUTES.settingsAccess}
              icon={BotIcon}
              tone="primary"
              title="Claude et accès"
              state={
                tokens.data && !grants.isPending
                  ? accessSummary(
                      tokens.data.length,
                      grants.data?.length ?? null,
                    )
                  : null
              }
            />
          </SettingsGroup>
        )}

        {admin && (
          <SettingsGroup label="Administration">
            <SettingsLinkRow
              to={ROUTES.settingsUsers}
              icon={UsersRoundIcon}
              tone="success"
              title="Utilisateurs"
              state={
                users.data
                  ? countLabel(
                      users.data.length,
                      'compte',
                      'comptes',
                      'Inviter',
                    )
                  : null
              }
            />
          </SettingsGroup>
        )}

        {!admin && (
          <SettingsGroup label="Mes données">
            <SettingsLinkRow
              to={ROUTES.settingsData}
              icon={DatabaseIcon}
              tone="info"
              title="Mes données"
              state="Télécharger"
            />
            <SettingsLinkRow
              to={ROUTES.settingsPrivacy}
              icon={EyeIcon}
              tone="info"
              title="Vos données ici"
              state="Où, qui, combien de temps"
            />
          </SettingsGroup>
        )}

        {/* Every notification, this device, quiet hours (#721, #722); none
            for the admin account, which holds no money (#704). */}
        {!admin && (
          <SettingsGroup label="Notifications">
            <SettingsLinkRow
              to={ROUTES.settingsNotifications}
              icon={BellIcon}
              tone="primary"
              title="Notifications"
              state={notificationsSummary(notifications.data)}
            />
          </SettingsGroup>
        )}

        {/* Saved in this browser (#539). */}
        <InstallSettings />

        <PhoneSignOut />

        {/* The account deletion stays last, alone. The admin account has
            none: it goes only once nobody else is left (#547). */}
        {!admin && (
          <SettingsGroup label="Zone dangereuse">
            <SettingsLinkRow
              to={ROUTES.settingsDanger}
              icon={TriangleAlertIcon}
              tone="danger"
              title="Zone dangereuse"
              state="Supprimer le compte"
            />
          </SettingsGroup>
        )}
      </div>
    </div>
  )
}
