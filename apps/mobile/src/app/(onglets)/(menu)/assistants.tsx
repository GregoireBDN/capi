import { askLabel, askModule, PAGE_PHRASES } from '@capi/shared/ask-phrases'
import { journalWeekLine } from '@capi/shared/assistant-journal'
import type { AssistantState } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Bot,
  History,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react-native'
import { AccessRow } from '#/assistants/AccessRow'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { PHRASE_LOOKS } from '#/assistants/icons'
import { assistantJournalQuery } from '#/assistants/queries'
import { useAccesses } from '#/assistants/use-accesses'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { SettingsLink, SettingsSection } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

const open = (address: string) => {
  haptic.open()
  router.push(address)
}

/** The three assistants: their mark, a ✓ once connected; a tap says how. */
function Assistants({ states }: { states: readonly AssistantState[] }) {
  const theme = useTheme()
  return (
    <Card accessibilityLabel="Assistants" style={{ paddingVertical: 4 }}>
      {states.map(({ assistant, connected }) => (
        <Row
          key={assistant.id}
          leading={
            <AssistantLogo id={assistant.id} size={40} connected={connected} />
          }
          title={assistant.name}
          amount={
            <T
              size={16.5}
              color={connected ? theme.primary : theme.muted}
              numberOfLines={1}
            >
              {connected ? 'Connecté' : 'Connecter'}
            </T>
          }
          onPress={() => open(`/assistant?id=${assistant.id}`)}
        />
      ))}
    </Card>
  )
}

/** « Demander à l’IA » (#1059): the ready questions of the modules that are on. */
function Questions() {
  const theme = useTheme()
  const isOn = useModules()
  const phrases = PAGE_PHRASES.filter((id) => {
    const module = askModule(id)
    return module === undefined || isOn(module)
  })
  if (phrases.length === 0) return null
  return (
    <SettingsSection title="Demander à l’IA">
      {phrases.map((id) => {
        const look = PHRASE_LOOKS[id]
        return (
          <SettingsLink
            key={id}
            icon={look?.icon ?? Sparkles}
            color={theme[look?.tone ?? 'primary']}
            title={askLabel(id)}
            to={`/question?phrase=${id}`}
          />
        )
      })}
    </SettingsSection>
  )
}

/** « Journal » (#1058): shown once an assistant has written something. */
function Journal() {
  const theme = useTheme()
  const entries = useQuery(assistantJournalQuery).data ?? []
  if (entries.length === 0) return null
  return (
    <SettingsLink
      icon={History}
      color={theme.chart7}
      title="Journal"
      state={journalWeekLine(entries, new Date())}
      to="/journal"
    />
  )
}

/**
 * Assistants (#1054): Claude, ChatGPT and Gemini with their state, the
 * ready questions once one is connected, what they can do, then every
 * access, the script keys with them (#1291), each a half panel. With
 * « Assistant IA » off, the keys alone stay: a script reads Capi whatever
 * that switch says (#1053).
 */
export default function AssistantsPage() {
  const theme = useTheme()
  const on = useModules()('assistant')
  const { keys, accesses, states, now } = useAccesses()
  return (
    <Screen>
      <PageHeader
        title="Assistants"
        icon={Bot}
        back={{ label: 'Menu', href: '/menu' }}
      />
      {on && <Assistants states={states} />}
      {on && states.some((state) => state.connected) && <Questions />}
      {on && (
        <SettingsSection title="En détail">
          <SettingsLink
            icon={ShieldCheck}
            color={theme.chart3}
            title="Ce qu’il peut faire"
            to="/pouvoirs"
          />
          <Journal />
        </SettingsSection>
      )}
      <SettingsSection title="Accès">
        {keys.isError ? (
          <LoadError
            error={keys.error}
            busy={keys.isFetching}
            onRetry={() => void keys.refetch()}
          />
        ) : accesses.length > 0 ? (
          <Card
            accessibilityLabel="Accès actifs"
            style={{ paddingVertical: 4 }}
          >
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
      </SettingsSection>
      {on && (
        <T size={14} color={theme.muted}>
          Claude, ChatGPT et Gemini sont des marques de leurs propriétaires,
          sans lien avec Capi.
        </T>
      )}
    </Screen>
  )
}
