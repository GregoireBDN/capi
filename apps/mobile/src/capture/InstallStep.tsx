import { captureCode, KEY_DURATIONS, uniqueName } from '@capi/shared/accesses'
import {
  CAPTURE_WORDS,
  INSTALL_TITLES,
  installBack,
  linkShortcut,
  SHORTCUT_LINKS,
} from '@capi/shared/capture-setup'
import type { InstallPhase, ShortcutFile } from '@capi/shared/capture-setup'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Download, Link } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Linking, View } from 'react-native'
import { accessKeysQuery, createAccessKey } from '#/assistants/queries'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { ORIGIN } from '#/lib/api-client'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { ShortcutsMark } from './PhoneScreen'

/**
 * The code the shortcut needs (#1017: it only notes payments), made in the
 * first step (#1821, the web's `useInstall`). Shown nowhere, kept in the
 * panel's state only: gone once the panel closes.
 */
export function useInstall() {
  const taken = useQuery(accessKeysQuery).data ?? []
  const [asked, setAsked] = useState<InstallPhase>('start')
  const [token, setToken] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const fresh = useFresh((error) => setFailure(saveFailure(error)))
  const phase =
    asked === 'duration' && fresh.stale ? ('identity' as const) : asked
  return {
    phase,
    token,
    failure,
    busy: fresh.busy,
    again: fresh.again,
    /** Raccourcis opens on it: next, its code. */
    next: () => setAsked('link'),
    begin: () => {
      haptic.open()
      setAsked(token ? 'ready' : 'duration')
    },
    back: () => {
      setFailure(null)
      if (phase === 'identity') fresh.forget()
      setAsked(installBack(phase))
    },
    choose: (expiresInDays: number | null) => {
      setFailure(null)
      void fresh.run(async () => {
        const created = await createAccessKey({
          name: uniqueName(
            'Téléphone',
            taken.map(({ name }) => name),
          ),
          scope: 'capture',
          expiresInDays,
        })
        haptic.done()
        setToken(created.token)
        setAsked('ready')
      })
    },
  }
}

export type Install = ReturnType<typeof useInstall>

/** The first step once begun, in place of its card. */
export function InstallStep({
  install,
  file,
  height,
}: {
  install: Install
  file: ShortcutFile
  height: number
}) {
  const { phase, token, busy, failure } = install
  if (phase === 'start') return null
  const title = (
    <T size={24} weight={600} style={{ textAlign: 'center' }}>
      {INSTALL_TITLES[phase]}
    </T>
  )
  if (phase === 'duration')
    return (
      <View style={{ gap: 14, opacity: busy ? 0.5 : 1 }}>
        <View style={{ paddingVertical: 6 }}>{title}</View>
        {KEY_DURATIONS.map(({ label, days }) => (
          <DurationCard
            key={label}
            label={label}
            onPress={() => {
              if (!busy) install.choose(days)
            }}
          />
        ))}
        <Failure>{failure}</Failure>
      </View>
    )
  if (phase === 'identity')
    return (
      <View style={{ gap: 16 }}>
        <View style={{ paddingVertical: 6 }}>{title}</View>
        <Identity onDone={install.again} />
        <Failure>{failure}</Failure>
      </View>
    )
  return (
    <ReadyCard height={height}>
      <ShortcutsMark size={72} />
      {title}
      {phase === 'link' ? (
        <Button
          icon={Link}
          label={CAPTURE_WORDS.link}
          onPress={() => {
            haptic.open()
            void Linking.openURL(
              linkShortcut(file, captureCode(ORIGIN, token ?? '')),
            ).catch(() => undefined)
          }}
        />
      ) : (
        <Button
          icon={Download}
          label={CAPTURE_WORDS.install}
          onPress={() => {
            haptic.open()
            const link = SHORTCUT_LINKS[file]
            void Linking.openURL(
              link.startsWith('/') ? `${ORIGIN}${link}` : link,
            ).catch(() => undefined)
            install.next()
          }}
        />
      )}
    </ReadyCard>
  )
}

function ReadyCard({
  height,
  children,
}: {
  height: number
  children: ReactNode
}) {
  return (
    <Card
      style={{
        minHeight: height,
        padding: 18,
        gap: 20,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </Card>
  )
}

/** A length, on a white card of its own (his ask, 2026-12-31). */
function DurationCard({
  label,
  onPress,
}: {
  label: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press onPress={onPress}>
      <Card
        style={{
          minHeight: 72,
          borderRadius: radii.card,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <T size={19} weight={600}>
          {label}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Card>
    </Press>
  )
}
