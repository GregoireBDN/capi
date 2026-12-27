import { MODULES, modulesOf, OFFERED_MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileUp, Landmark } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { modulesControllerChoose } from '#/api'
import { Failure, Lights } from '#/auth/AuthFrame'
import { Wordmark } from '#/ui/Wordmark'
import { NeedPills } from '#/auth/NeedPills'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import type { PagePath } from '#/lib/pages'
import { modulesQuery, refreshAll, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

/** A new account's first screen (#985): what it needs, then its first data. */
export default function Welcome() {
  const [chosen, setChosen] = useState(false)
  const modules = useQuery(modulesQuery).data?.modules
  if (chosen) return <FirstData />
  // The pills start from the account's own switches.
  if (!modules) return <Page title="Bienvenue">{null}</Page>
  return (
    <Needs
      start={OFFERED_MODULES.filter(
        (id) =>
          modules.find((module) => module.id === id)?.enabled ??
          MODULES[id].defaultOn,
      )}
      onDone={() => setChosen(true)}
    />
  )
}

function Needs({
  start,
  onDone,
}: {
  start: readonly ModuleId[]
  onDone: () => void
}) {
  const theme = useTheme()
  const name = useMe().data?.name.trim().split(' ')[0]
  const [chosen, setChosen] = useState<ReadonlySet<ModuleId>>(
    () => new Set(start),
  )
  const { busy, failure, run } = useAttempt()
  const flip = (id: ModuleId) =>
    setChosen((now) => {
      const next = new Set(now)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const save = () =>
    void run(async () => {
      await modulesControllerChoose<true>({
        body: { enabled: modulesOf(chosen) },
      })
      haptic.done()
      void refreshAll()
      onDone()
    }, 'Pas enregistré, réessaie')
  return (
    <Page
      title={name ? `Bienvenue, ${name}` : 'Bienvenue'}
      note="De quoi as-tu besoin ?"
    >
      <NeedPills chosen={chosen} onFlip={flip} />
      <Failure>{failure}</Failure>
      <Button label="Continuer" busy={busy} onPress={save} />
      <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
        Tout se change dans Réglages.
      </T>
    </Page>
  )
}

function FirstData() {
  const leave = (page?: PagePath) => {
    haptic.open()
    router.back()
    if (page) router.push(page)
  }
  return (
    <Page title="C’est prêt" note="Par quoi commencer ?">
      <Button
        icon={Landmark}
        label="Ajouter un compte"
        onPress={() => leave('/accounts')}
      />
      <Button
        kind="quiet"
        icon={FileUp}
        label="Importer un relevé"
        onPress={() => leave('/import')}
      />
      <TextLink label="Plus tard" onPress={() => leave()} />
    </Page>
  )
}

function Page({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  const theme = useTheme()
  const { top, bottom } = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Lights />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: 20,
          padding: 20,
          paddingTop: top + 24,
          paddingBottom: bottom + 24,
        }}
      >
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Wordmark width={110} />
          <T
            size={27}
            weight={600}
            accessibilityRole="header"
            style={{ textAlign: 'center' }}
          >
            {title}
          </T>
          {note && <T color={theme.muted}>{note}</T>}
        </View>
        {children}
      </ScrollView>
    </View>
  )
}
