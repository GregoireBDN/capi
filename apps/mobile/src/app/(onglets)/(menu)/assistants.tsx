import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { reachedCapabilities } from '@capi/shared/assistant-capabilities'
import { assistantSteps } from '@capi/shared/assistant-steps'
import { journalWeekLine } from '@capi/shared/assistant-journal'
import type { AssistantState } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Bot,
  Check,
  History,
  Plus,
  ShieldCheck,
  KeyRound,
  Smartphone,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AccessRow } from '#/assistants/AccessRow'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { assistantJournalQuery } from '#/assistants/queries'
import { useAccesses } from '#/assistants/use-accesses'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const open = (address: string) => {
  haptic.open()
  router.push(address)
}

/** The card's one mark: a ✓ once connected, a + while it is not. */
function StateMark({ connected }: { connected: boolean }) {
  const theme = useTheme()
  const Icon = connected ? Check : Plus
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        // A white round on the blue card, in both themes, as on the web.
        backgroundColor: connected ? '#ffffff' : theme.band,
      }}
    >
      <Icon size={17} color={theme.primary} strokeWidth={2.8} />
    </View>
  )
}

/**
 * One card per assistant (the owner's choices, 2026-12-30, #1788): its
 * mark and its name, the whole card blue with a ✓ once it is connected,
 * white with a + while it is not. A tap opens its window, whose tiles say
 * where it is connected.
 */
function Assistants({
  states,
  canConnect,
}: {
  states: readonly AssistantState[]
  /** Whether it has a way in on this server. */
  canConnect: (state: AssistantState) => boolean
}) {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Assistants" style={{ gap: 10 }}>
      {states.map((state) => {
        const { assistant, connected } = state
        return (
          <Press
            key={assistant.id}
            accessibilityLabel={`${assistant.name}, ${connected ? 'connecté' : 'pas connecté'}`}
            onPress={() => open(`/assistant?id=${assistant.id}`)}
            style={{
              minHeight: 72,
              borderRadius: radii.card,
              paddingVertical: 10,
              paddingHorizontal: 14,
              gap: 13,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: connected ? theme.primary : theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <AssistantLogo id={assistant.id} size={48} onBlue={connected} />
            <T
              size={19}
              weight={600}
              color={connected ? theme.onPrimary : theme.foreground}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {assistant.name}
            </T>
            {canConnect(state) && <StateMark connected={connected} />}
          </Press>
        )
      })}
    </View>
  )
}

/** A row of the page's last card: a white icon on a blue tile, one word. */
function DetailRow({
  icon,
  title,
  word,
  open: unfolded,
  onPress,
}: {
  icon: LucideIcon
  title: string
  word?: string
  /** Folds out under the card (« Accès »). */
  open?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Row
      slim
      leading={
        <Disc
          icon={icon}
          color={theme.primary}
          solid
          size={34}
          style={{ borderRadius: 11 }}
        />
      }
      title={title}
      amount={
        word !== undefined && (
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {word}
          </T>
        )
      }
      open={unfolded}
      onPress={() => {
        haptic.open()
        onPress()
      }}
    />
  )
}

/** « Journal » (#1058): shown once an assistant has written something. */
function Journal() {
  const entries = useQuery(assistantJournalQuery).data ?? []
  if (entries.length === 0) return null
  return (
    <DetailRow
      icon={History}
      title="Journal"
      word={journalWeekLine(entries, new Date())}
      onPress={() => router.push('/journal')}
    />
  )
}

/** Every key and connected app, then the two keys one can make. */
function Accesses() {
  const theme = useTheme()
  const { keys, accesses, now } = useAccesses()
  return (
    <>
      {keys.isError ? (
        <LoadError
          error={keys.error}
          busy={keys.isFetching}
          onRetry={() => void keys.refetch()}
        />
      ) : accesses.length > 0 ? (
        <Card accessibilityLabel="Accès actifs" style={{ paddingVertical: 4 }}>
          {accesses.map((access) => (
            <AccessRow key={access.key} access={access} now={now} />
          ))}
        </Card>
      ) : (
        keys.data && (
          <Card>
            <EmptyState
              inline
              icon={ShieldCheck}
              color={theme.chart3}
              title="Aucun accès"
            />
          </Card>
        )
      )}
      <Button
        kind="quiet"
        icon={Plus}
        label="Nouvelle clé"
        onPress={() => open('/nouvelle-cle?pour=script')}
      />
      <Button
        kind="quiet"
        icon={Smartphone}
        label={CAPTURE_WORDS.title}
        onPress={() => open('/settings/capture')}
      />
    </>
  )
}

/**
 * Assistants (#1054, redone #1788 like the web page): one card per
 * assistant, blue once connected, a tap opening its window of tiles; then one card of three
 * rows: the journal, what an assistant can do, and « Accès », which unfolds
 * every access, the script keys with them (#1291). The ready questions left
 * the page (the search takes them). With « Assistant IA » off, the keys
 * alone stay: a script reads Capi whatever that switch says (#1053).
 */
export default function AssistantsPage() {
  const theme = useTheme()
  const isOn = useModules()
  const on = isOn('assistant')
  const { accesses, states, remoteOn, skill } = useAccesses()
  const [unfolded, setUnfolded] = useState(false)
  return (
    <Screen>
      <PageHeader
        title="Assistants"
        icon={Bot}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {on && (
        <Assistants
          states={states}
          canConnect={(state) =>
            assistantSteps(state, { remoteOn, skill, device: 'phone' }).length >
            0
          }
        />
      )}
      {on ? (
        <Card style={{ paddingVertical: 4 }}>
          <Journal />
          <DetailRow
            icon={ShieldCheck}
            title="Ce qu’il peut faire"
            word={String(reachedCapabilities(isOn))}
            onPress={() => router.push('/pouvoirs')}
          />
          <DetailRow
            icon={KeyRound}
            title="Accès"
            word={String(accesses.length)}
            open={unfolded}
            onPress={() => setUnfolded((was) => !was)}
          />
        </Card>
      ) : (
        <SettingsSection title="Accès">
          <Accesses />
        </SettingsSection>
      )}
      {on && unfolded && <Accesses />}
      {on && (
        <T size={14} color={theme.muted}>
          Claude, ChatGPT et Gemini sont des marques de leurs propriétaires,
          sans lien avec Capi.
        </T>
      )}
    </Screen>
  )
}
