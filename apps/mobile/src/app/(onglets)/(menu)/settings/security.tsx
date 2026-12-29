import { securityState } from '@capi/shared/security'
import {
  SECURITY_BLOCKS,
  SECURITY_QUESTIONS,
  SECURITY_ROWS,
  SECURITY_WORDS,
} from '@capi/shared/security-list'
import type { SecurityRowId } from '@capi/shared/security-list'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import type { UserKeyStatusDto } from '#/api/types.gen'
import { accessKeysQuery } from '#/assistants/queries'
import { GOOGLE_SIGNS_IN } from '#/auth/google-offer'
import { GoogleMark } from '#/auth/GoogleMark'
import { jar } from '#/lib/api-client'
import { locksWithFaceId, setLocksWithFaceId } from '#/lib/device'
import { askOwner, canAskOwner } from '#/lib/face-id'
import { haptic } from '#/lib/haptics'
import { SETTING_TONES } from '#/lib/module-tones'
import { dataKeyQuery, providersQuery, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import {
  identitiesQuery,
  secondFactorQuery,
  sessionsQuery,
} from '#/settings/security-queries'
import { SETTING_ICONS } from '#/settings/setting-pages'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { SetRow } from '#/ui/SetRow'
import { SettingTile } from '#/ui/SettingTile'
import { T } from '#/ui/T'
import { TileSwitchRow } from '#/ui/TileSwitchRow'
import { toastFailed } from '#/ui/Toast'

const CARD = { paddingVertical: 4 } as const

const QUESTION_ROUTES = { locked: '/ouvrir', key: '/cle-de-secours' } as const

/** The one thing to do, as a question; nothing once it is settled. */
function Question({ dataKey }: { dataKey: UserKeyStatusDto }) {
  const state = securityState(dataKey)
  const question = SECURITY_QUESTIONS[state]
  if (state === 'ok' || !question) return null
  return (
    <Card style={{ gap: 14, padding: 18 }}>
      <T size={20} weight={600} accessibilityRole="header">
        {question.title}
      </T>
      <Button
        label={question.action}
        onPress={() => {
          haptic.open()
          router.push(QUESTION_ROUTES[state])
        }}
      />
    </Card>
  )
}

function Tile({
  row,
  block,
}: {
  row: SecurityRowId
  block: keyof typeof SECURITY_BLOCKS
}) {
  const theme = useTheme()
  return (
    <SettingTile
      glyph={SECURITY_ROWS[row].glyph}
      color={theme[SETTING_TONES[SECURITY_BLOCKS[block].tone]]}
    />
  )
}

/** One line: its icon, its name, one word; a tap opens its half panel. */
function Line({
  row,
  block = 'entry',
  value,
  to,
}: {
  row: SecurityRowId
  block?: keyof typeof SECURITY_BLOCKS
  value?: string
  to: Href
}) {
  return (
    <SetRow
      tile={<Tile row={row} block={block} />}
      title={SECURITY_ROWS[row].label}
      value={value}
      onOpen={() => router.push(to)}
    />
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
    <TileSwitchRow
      glyph={SECURITY_ROWS.lock.glyph}
      color={theme.primary}
      title={SECURITY_ROWS.lock.label}
      value={on}
      onChange={(next) => void change(next)}
    />
  )
}

/** Google's « G » where the other rows have their icon. */
function GoogleTile() {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 34,
        height: 34,
        borderRadius: 34 * 0.3,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.control,
      }}
    >
      <GoogleMark size={18} />
    </View>
  )
}

/** How I come in: the password, Google, this phone's lock, the code. */
function Entry({ dataKey }: { dataKey: UserKeyStatusDto | undefined }) {
  const admin = useMe().data?.role === 'admin'
  const second = useQuery(secondFactorQuery).data
  const providers = useQuery(providersQuery).data?.providers ?? []
  const google = providers.includes('google') && !admin
  const identities = useQuery({ ...identitiesQuery, enabled: google }).data
  const linked = Boolean(identities?.length)
  return (
    <Card accessibilityLabel={SECURITY_BLOCKS.entry.label} style={CARD}>
      <Line row="password" to="/mot-de-passe" />
      {google && (GOOGLE_SIGNS_IN || linked) && (
        <SetRow
          tile={<GoogleTile />}
          title="Google"
          value={
            identities && (linked ? SECURITY_WORDS.linked : SECURITY_WORDS.link)
          }
          onOpen={() => router.push('/google')}
        />
      )}
      <FaceIdLock />
      <Line
        row={second?.totp ? 'totp' : 'email'}
        value={SECURITY_WORDS.on}
        to="/deuxieme-etape"
      />
      {/* While none is kept, the question above asks for it. */}
      {dataKey?.recoveryKey === 'confirmed' && (
        <Line
          row="recovery"
          value={SECURITY_WORDS.kept}
          to={dataKey.unlocked ? '/cle-de-secours' : '/ouvrir'}
        />
      )}
    </Card>
  )
}

/** What is connected to the account; the admin reads no data (#704). */
function Connected() {
  const admin = useMe().data?.role === 'admin'
  const sessions = useQuery(sessionsQuery).data
  const tools = useQuery({ ...accessKeysQuery, enabled: !admin }).data?.length
  return (
    <Card accessibilityLabel={SECURITY_BLOCKS.connected.label} style={CARD}>
      <Line
        row="devices"
        block="connected"
        value={sessions && `${sessions.length}`}
        to="/appareils"
      />
      {!admin && (
        <Line
          row="tools"
          block="connected"
          value={tools ? `${tools}` : undefined}
          to="/assistants"
        />
      )}
    </Card>
  )
}

/**
 * Réglages › Sécurité (#1644, the owner's « Une question, puis des noms »,
 * 2026-12-29), the web page's own: the one thing to do asked on top, gone
 * once settled, then a name a line and one word on its right; the rest is
 * in the half panel a tap opens. The script keys are listed with the
 * assistants' accesses (#1291). « Google » shows when the server signs in
 * with it and the account is not the admin (ADR 0012, #1520), and only
 * once linked while the app does not offer it (`GOOGLE_SIGNS_IN`). Passkeys
 * come with #1351.
 */
export default function SecurityPage() {
  const dataKey = useQuery(dataKeyQuery).data
  return (
    <Screen>
      <PageHeader
        title="Sécurité"
        icon={SETTING_ICONS.security}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {dataKey && <Question dataKey={dataKey} />}
      <Entry dataKey={dataKey} />
      <Connected />
    </Screen>
  )
}
