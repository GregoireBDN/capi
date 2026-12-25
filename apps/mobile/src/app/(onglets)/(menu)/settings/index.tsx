import {
  Bell,
  Blocks,
  CarFront,
  Database,
  Eye,
  ListFilter,
  LogOut,
  Settings,
  ShieldCheck,
  SunMoon,
  Tags,
  User,
  Users,
  Zap,
} from 'lucide-react-native'
import { ask } from '#/lib/ask'
import { signOut, useMe, useModules } from '#/lib/queries'
import { usePending } from '#/offline/use-sender'
import { leavingQuestion } from '@capi/shared/offline-queue'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { SettingsLink, SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'

/**
 * Réglages (#1347), the web page's own list: titled sections, one colour
 * each, a setting in its own card with its icon and its name only. The
 * admin account holds no money (#704): its account and its security alone.
 */
export default function SettingsPage() {
  const theme = useTheme()
  const admin = useMe().data?.role === 'admin'
  const isOn = useModules()
  const waiting = usePending().length
  return (
    <Screen>
      <PageHeader
        title="Réglages"
        icon={Settings}
        back={{ label: 'Menu', href: '/menu' }}
      />
      <SettingsSection title="Moi">
        <SettingsLink
          icon={User}
          color={theme.primary}
          title="Compte"
          to="/settings/account"
        />
        <SettingsLink
          icon={ShieldCheck}
          color={theme.primary}
          title="Sécurité"
          to="/settings/security"
        />
        {!admin && (
          <SettingsLink
            icon={Bell}
            color={theme.primary}
            title="Notifications"
            to="/settings/notifications"
          />
        )}
        <SettingsLink
          icon={SunMoon}
          color={theme.primary}
          title="Apparence"
          to="/settings/appearance"
        />
      </SettingsSection>
      {!admin && (
        <SettingsSection title="Mon Capi">
          <SettingsLink
            icon={Blocks}
            color={theme.chart1}
            title="Modules"
            to="/settings/modules"
          />
          {/* The iPhone shortcut is set up from Safari (#1018). */}
          <SettingsLink
            icon={Zap}
            color={theme.chart1}
            title="Saisie automatique"
            onPress={() => openWeb('/settings/capture')}
          />
        </SettingsSection>
      )}
      {!admin && (
        <SettingsSection title="Classement">
          <SettingsLink
            icon={Tags}
            color={theme.warning}
            title="Catégories"
            to="/categories"
          />
          <SettingsLink
            icon={ListFilter}
            color={theme.warning}
            title="Règles"
            to="/rules"
          />
          <SettingsLink
            icon={Users}
            color={theme.warning}
            title="Contacts"
            to="/owed/contacts"
          />
          {isOn('fuel') && (
            <SettingsLink
              icon={CarFront}
              color={theme.warning}
              title="Voitures"
              to="/settings/cars"
            />
          )}
        </SettingsSection>
      )}
      {!admin && (
        <SettingsSection title="Données">
          <SettingsLink
            icon={Database}
            color={theme.chart7}
            title="Mes données"
            to="/settings/data"
          />
          <SettingsLink
            icon={Eye}
            color={theme.chart7}
            title="Vos données ici"
            to="/settings/privacy"
          />
        </SettingsSection>
      )}
      <Button
        kind="danger"
        icon={LogOut}
        label="Se déconnecter"
        onPress={() =>
          ask({
            title: 'Se déconnecter ?',
            about: 'Tu devras te reconnecter pour revoir tes comptes.',
            action: 'Se déconnecter',
            // What waits on the phone would be lost: said first (#1353).
            ...(waiting > 0 ? leavingQuestion(waiting) : {}),
            cancel: 'Annuler',
            run: () => void signOut(),
          })
        }
      />
    </Screen>
  )
}
