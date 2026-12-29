import { SETTING_ICONS } from '#/settings/setting-pages'
import { plural } from '@capi/shared/plural'
import {
  secondStepWays,
  SECURITY_WORDS,
  securityScore,
  securityState,
} from '@capi/shared/security'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Asterisk,
  KeyRound,
  LockKeyhole,
  LockKeyholeOpen,
  MonitorSmartphone,
  RectangleEllipsis,
  ScanFace,
  ShieldCheck,
  Terminal,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { UserKeyStatusDto } from '#/api/types.gen'
import { accessKeysQuery } from '#/assistants/queries'
import { GoogleMark } from '#/auth/GoogleMark'
import { jar } from '#/lib/api-client'
import { locksWithFaceId, setLocksWithFaceId } from '#/lib/device'
import { askOwner, canAskOwner } from '#/lib/face-id'
import { haptic } from '#/lib/haptics'
import { dataKeyQuery, providersQuery, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import {
  identitiesQuery,
  secondFactorQuery,
  sessionsQuery,
} from '#/settings/security-queries'
import { SettingsLink, SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

const HERO = {
  ok: { icon: ShieldCheck, action: null },
  locked: {
    icon: LockKeyhole,
    action: { icon: LockKeyholeOpen, label: 'Ouvrir', to: '/ouvrir' },
  },
  key: {
    icon: KeyRound,
    action: { icon: KeyRound, label: 'Garder mon code', to: '/cle-de-secours' },
  },
} as const satisfies Record<
  string,
  {
    icon: LucideIcon
    action: { icon: LucideIcon; label: string; to: string } | null
  }
>

/**
 * The answer first, flat on the page (the owner's « C · Grand chiffre »,
 * #1097): how many safeguards are in place as the big figure, the state's
 * badge beside it, the words under it, then the one button when something
 * is to do.
 */
function Hero({ dataKey }: { dataKey: UserKeyStatusDto }) {
  const theme = useTheme()
  const state = securityState(dataKey)
  const { done, total } = securityScore(dataKey)
  const { icon, action } = HERO[state]
  return (
    <View accessibilityLabel="État" style={{ gap: 12, paddingHorizontal: 5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <T
          size={52}
          weight="figure"
          allowFontScaling={false}
          style={{ lineHeight: 56 }}
        >
          {`${done} sur ${total}`}
        </T>
        <Disc
          icon={icon}
          solid
          size={38}
          color={state === 'ok' ? theme.chart6 : theme.chart4}
          style={{ marginBottom: 8 }}
        />
      </View>
      <T weight={500} color={theme.muted}>
        {SECURITY_WORDS[state]}
      </T>
      {action && (
        <Button
          icon={action.icon}
          label={action.label}
          onPress={() => {
            haptic.open()
            router.push(action.to)
          }}
        />
      )}
    </View>
  )
}

/** Face ID at the door of the app, on this phone (#1332). */
function FaceIdLock() {
  const theme = useTheme()
  const [on, setOn] = useState(locksWithFaceId)
  const change = async (next: boolean) => {
    if (!(await canAskOwner()))
      return toastFailed('iPhone sans code : ajoutes-en un')
    // Whoever holds the open phone does not take the lock off.
    if (!(await askOwner())) return
    setLocksWithFaceId(next)
    setOn(next)
  }
  // A browser build keeps no session of its own: nothing to lock.
  if (!jar) return null
  return (
    <Card
      style={{ paddingHorizontal: 14, paddingVertical: 4, borderRadius: 30 }}
    >
      <SwitchRow
        icon={ScanFace}
        color={theme.primary}
        label="Verrouiller avec Face ID"
        value={on}
        onChange={(next) => void change(next)}
      />
    </Card>
  )
}

/** Google's « G » where the other rows have their icon. */
function GoogleDisc() {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.control,
      }}
    >
      <GoogleMark size={18} />
    </View>
  )
}

/**
 * Réglages › Sécurité, « B · La réponse d'abord » (2026-12-06): the top says
 * whether anything needs doing, then one line per topic with its state; the
 * rest is in the half panel a tap opens. The recovery key opens its
 * creation at once and the script keys are listed with the assistants'
 * accesses (#1288, #1291). « Google » shows when the server signs in with
 * it and the account is not the admin (ADR 0012), as on the web (#1520).
 * Passkeys come with #1351.
 */
export default function SecurityPage() {
  const theme = useTheme()
  const admin = useMe().data?.role === 'admin'
  const dataKey = useQuery(dataKeyQuery).data
  const second = useQuery(secondFactorQuery).data
  const sessions = useQuery(sessionsQuery).data
  const providers = useQuery(providersQuery).data?.providers ?? []
  const google = providers.includes('google') && !admin
  const identities = useQuery({ ...identitiesQuery, enabled: google }).data
  const scripts = useQuery({ ...accessKeysQuery, enabled: !admin }).data?.length
  const ways = second && secondStepWays(second.totp, second.passkeys)
  return (
    <Screen>
      <PageHeader
        title="Sécurité"
        icon={SETTING_ICONS.security}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {dataKey && <Hero dataKey={dataKey} />}
      <SettingsSection>
        <FaceIdLock />
        <SettingsLink
          icon={Asterisk}
          color={theme.primary}
          title="Mot de passe"
          to="/mot-de-passe"
        />
        {google && (
          <SettingsLink
            mark={<GoogleDisc />}
            title="Google"
            state={identities && (identities.length > 0 ? 'Lié' : 'Lier')}
            to="/google"
          />
        )}
        <SettingsLink
          icon={RectangleEllipsis}
          color={theme.primary}
          title="Double authentification"
          state={ways ? plural(ways, 'moyen') : undefined}
          to="/deuxieme-etape"
        />
        {dataKey?.hasKey && (
          <SettingsLink
            icon={KeyRound}
            color={theme.primary}
            title="Code de secours"
            state={dataKey.recoveryKey === 'confirmed' ? 'Gardé' : 'À garder'}
            warn={dataKey.recoveryKey !== 'confirmed'}
            to={dataKey.unlocked ? '/cle-de-secours' : '/ouvrir'}
          />
        )}
        <SettingsLink
          icon={MonitorSmartphone}
          color={theme.primary}
          title="Appareils"
          state={sessions ? plural(sessions.length, 'appareil') : undefined}
          to="/appareils"
        />
        {!admin && (
          <SettingsLink
            icon={Terminal}
            color={theme.primary}
            title="Scripts"
            state={scripts ? `${scripts} accès` : undefined}
            to="/assistants"
          />
        )}
      </SettingsSection>
    </Screen>
  )
}
