import { assistantSteps } from '@capi/shared/assistant-steps'
import type { AssistantStep } from '@capi/shared/assistant-steps'
import { journalWeekLine } from '@capi/shared/assistant-journal'
import type { AssistantState } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Bot,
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
import { StepDisc } from '#/assistants/StepMarks'
import { useAccesses } from '#/assistants/use-accesses'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const open = (address: string) => {
  haptic.open()
  router.push(address)
}

/** « + Connecter », pale blue, on the card of an assistant not connected yet. */
function ConnectPill() {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 30,
        borderRadius: 15,
        paddingLeft: 9,
        paddingRight: 13,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <Plus size={15} color={theme.primary} strokeWidth={2.6} />
      <T size={15.5} weight={600} color={theme.primary}>
        Connecter
      </T>
    </View>
  )
}

/**
 * One card per assistant (the owner's choice, 2026-12-30, #1788): its mark,
 * its name, a round per way in and for Capi's methods, blue once done;
 * « + Connecter » while it is not connected. A tap opens its window.
 */
function Assistants({
  states,
  stepsFor,
}: {
  states: readonly AssistantState[]
  stepsFor: (state: AssistantState) => readonly AssistantStep[]
}) {
  return (
    <View accessibilityLabel="Assistants" style={{ gap: 10 }}>
      {states.map((state) => {
        const { assistant, connected } = state
        const steps = stepsFor(state)
        return (
          <Row
            key={assistant.id}
            card
            picks
            leading={<AssistantLogo id={assistant.id} size={48} />}
            title={assistant.name}
            trailing={
              connected ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {steps.map((step) => (
                    <StepDisc key={step.way} step={step} />
                  ))}
                </View>
              ) : (
                steps.length > 0 && <ConnectPill />
              )
            }
            onPress={() => open(`/assistant?id=${assistant.id}`)}
          />
        )
      })}
    </View>
  )
}

/** A row of the page's last card: a white icon on a blue disc, one word. */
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
      leading={<Disc icon={icon} color={theme.primary} solid size={34} />}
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
        label="Clé de capture"
        onPress={() => open('/nouvelle-cle?pour=phone')}
      />
    </>
  )
}

/**
 * Assistants (#1054, redone #1788 like the web page): one card per
 * assistant, a tap opening its window of tiles; then one card of three
 * rows: the journal, what an assistant can do, and « Accès », which unfolds
 * every access, the script keys with them (#1291). The ready questions left
 * the page (the search takes them). With « Assistant IA » off, the keys
 * alone stay: a script reads Capi whatever that switch says (#1053).
 */
export default function AssistantsPage() {
  const theme = useTheme()
  const on = useModules()('assistant')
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
          stepsFor={(state) =>
            assistantSteps(state, { remoteOn, skill, device: 'phone' })
          }
        />
      )}
      {on ? (
        <Card style={{ paddingVertical: 4 }}>
          <Journal />
          <DetailRow
            icon={ShieldCheck}
            title="Ce qu’il peut faire"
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
