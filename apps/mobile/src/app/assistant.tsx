import { formatAge } from '@capi/shared/access-labels'
import { CONNECTOR_WORDS } from '@capi/shared/assistant-connectors'
import type { AssistantId, SkillState } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { BookOpen, GlobeLock, Share2 } from 'lucide-react-native'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { Pill, Shown, Steps } from '#/assistants/Bits'
import { connectorAddressQuery } from '#/assistants/queries'
import { useAccesses } from '#/assistants/use-accesses'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { shareText } from '#/settings/share-text'
import { Button } from '#/ui/Button'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** The Skill's state in a few words (#1057). */
const SKILL_WORDS: Record<SkillState, string> = {
  current: 'Skill à jour',
  old: 'Skill à mettre à jour',
  none: 'Skill pas installé',
}

/** Where its connector is added, and Capi's address to paste there. */
function Connector({ id }: { id: AssistantId }) {
  const theme = useTheme()
  const address = useQuery(connectorAddressQuery)
  const words = CONNECTOR_WORDS[id]
  return (
    <>
      {'notice' in words && (
        <Pill icon={GlobeLock} color={theme.amber}>
          Pas encore en France
        </Pill>
      )}
      <Steps steps={words.steps} />
      {address.data ? (
        <>
          <Shown label="Adresse du connecteur">{address.data}</Shown>
          <Button
            kind="quiet"
            icon={Share2}
            label="Copier l’adresse"
            onPress={() => {
              haptic.open()
              void shareText(address.data ?? '')
            }}
          />
        </>
      ) : (
        !address.isPending && (
          <T size={16} color={theme.destructive}>
            Adresse introuvable : l’accès à distance n’est pas joignable.
          </T>
        )
      )}
    </>
  )
}

/**
 * One assistant (`?id=`), a half panel: whether it is connected and its
 * last use, then how to connect it from its site (the phone's app follows):
 * the steps and the connector's address. Connecting on a Mac (the Claude
 * app, Gemini CLI) and installing the Skill are done from a computer, in
 * the web app.
 */
export default function AssistantPanel() {
  const theme = useTheme()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { states, remoteOn, skill, now } = useAccesses()
  const state = states.find(({ assistant }) => assistant.id === id)
  if (!state) return <Sheet>{null}</Sheet>
  const { assistant, connected, lastSeen } = state
  return (
    <Sheet>
      <PanelPage
        title={assistant.name}
        leading={<AssistantLogo id={assistant.id} size={40} />}
        foot={40}
      >
        <T color={connected ? theme.primary : theme.muted}>
          {connected
            ? `Connecté${lastSeen ? `, utilisé ${formatAge(lastSeen, now)}` : ''}`
            : 'Pas encore connecté'}
        </T>
        {assistant.id === 'claude' && connected && (
          <Pill
            icon={BookOpen}
            color={skill === 'current' ? theme.good : theme.amber}
          >
            {SKILL_WORDS[skill]}
          </Pill>
        )}
        {remoteOn ? (
          <Connector id={assistant.id} />
        ) : (
          <T size={16.5} color={theme.muted}>
            L’accès à distance n’est pas activé sur ce serveur : cet assistant
            se connecte depuis un ordinateur, dans Capi sur le web.
          </T>
        )}
      </PanelPage>
    </Sheet>
  )
}
