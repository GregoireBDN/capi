import { CONNECTOR_WORDS } from '@capi/shared/assistant-connectors'
import { assistantSteps, isRemoteWay } from '@capi/shared/assistant-steps'
import type { ConnectWay } from '@capi/shared/assistant-steps'
import type { AssistantId } from '@capi/shared/assistants'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { GlobeLock, Share2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { Pill, Shown, Steps } from '#/assistants/Bits'
import { connectorAddressQuery } from '#/assistants/queries'
import { StepTile } from '#/assistants/StepMarks'
import { useAccesses } from '#/assistants/use-accesses'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { shareText } from '#/lib/share-text'
import { Button } from '#/ui/Button'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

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
 * One assistant (`?id=`), a half panel (« Trois grandes tuiles », the
 * owner's choice, 2026-12-30, #1788, the web's own window): its mark, then
 * one tile per thing to do, the phone's way first, blue with ✓ once done.
 * The chosen tile's steps are under them: the connector's address for the
 * way a phone can do; connecting on a Mac (the Claude app, Gemini CLI) and
 * installing the Skill are done from a computer, in the web app.
 */
export default function AssistantPanel() {
  const theme = useTheme()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { states, remoteOn, skill } = useAccesses()
  const [picked, setPicked] = useState<ConnectWay | null>(null)
  const state = states.find(({ assistant }) => assistant.id === id)
  if (!state) return <Sheet>{null}</Sheet>
  const { assistant } = state
  const steps = assistantSteps(state, { remoteOn, skill, device: 'phone' })
  const chosen = steps.find((step) => step.way === picked) ?? steps.at(0)
  return (
    <Sheet>
      <PanelPage title={assistant.name} foot={40}>
        <View style={{ alignItems: 'center' }}>
          <AssistantLogo id={assistant.id} size={64} />
        </View>
        <View
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}
        >
          {steps.map((step) => (
            <StepTile
              key={step.way}
              step={step}
              chosen={step.way === chosen?.way}
              onPress={() => {
                haptic.open()
                setPicked(step.way)
              }}
            />
          ))}
        </View>
        {chosen && isRemoteWay(chosen.way) ? (
          <Connector id={assistant.id} />
        ) : (
          <T size={16.5} color={theme.muted}>
            Depuis un ordinateur, dans Capi sur le web.
          </T>
        )}
      </PanelPage>
    </Sheet>
  )
}
