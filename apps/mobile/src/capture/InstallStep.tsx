import { captureCode, uniqueName } from '@capi/shared/accesses'
import {
  CAPTURE_WORDS,
  INSTALL_TITLES,
  installBack,
  linkShortcut,
  SHORTCUT_LINKS,
} from '@capi/shared/capture-setup'
import type { InstallPhase, ShortcutFile } from '@capi/shared/capture-setup'
import { useQuery } from '@tanstack/react-query'
import { Download, Link } from 'lucide-react-native'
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
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { ShortcutsMark } from './PhoneScreen'

/** Hands an address to iOS: Raccourcis opens on it. */
const openLink = (address: string) => {
  haptic.open()
  void Linking.openURL(address).catch(() => undefined)
}

/**
 * The first step's two keys (#1821, the web's `useInstall`). « Relier »
 * makes the code the shortcut needs (#1017: it only notes payments), shown
 * nowhere and kept in the panel's state only, then opens the shortcut with
 * it and goes to the next step.
 */
export function useInstall(onLinked: () => void) {
  const taken = useQuery(accessKeysQuery).data ?? []
  const [asked, setAsked] = useState<InstallPhase>('install')
  const [token, setToken] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const fresh = useFresh((error) => setFailure(saveFailure(error)))
  const phase = fresh.stale ? ('identity' as const) : asked
  const open = (file: ShortcutFile, code: string) => {
    openLink(linkShortcut(file, captureCode(ORIGIN, code)))
    onLinked()
  }
  return {
    phase,
    failure,
    busy: fresh.busy,
    again: fresh.again,
    installed: () => setAsked('link'),
    back: () => {
      setFailure(null)
      if (phase === 'identity') fresh.forget()
      setAsked(installBack(phase))
    },
    link: (file: ShortcutFile) => {
      if (token) return open(file, token)
      setFailure(null)
      void fresh.run(async () => {
        const created = await createAccessKey({
          name: uniqueName(
            'Téléphone',
            taken.map(({ name }) => name),
          ),
          scope: 'capture',
          expiresInDays: null,
        })
        setToken(created.token)
        open(file, created.token)
      })
    },
  }
}

export type Install = ReturnType<typeof useInstall>

/** The first step: one key at a time, in the steps' own panel. */
export function InstallStep({
  install,
  file,
  height,
}: {
  install: Install
  file: ShortcutFile
  height: number
}) {
  const { phase, busy, failure } = install
  const title = (
    <T size={24} weight={600} style={{ textAlign: 'center' }}>
      {INSTALL_TITLES[phase]}
    </T>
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
          disabled={busy}
          onPress={() => install.link(file)}
        />
      ) : (
        <Button
          icon={Download}
          label={CAPTURE_WORDS.install}
          onPress={() => {
            openLink(SHORTCUT_LINKS[file])
            install.installed()
          }}
        />
      )}
      <Failure>{failure}</Failure>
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
