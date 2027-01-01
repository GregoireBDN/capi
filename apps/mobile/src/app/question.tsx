import {
  askLabel,
  askLinks,
  askText,
  isAskPhrase,
} from '@capi/shared/ask-phrases'
import { ASSISTANTS } from '@capi/shared/assistants'
import type { Assistant } from '@capi/shared/assistants'
import { isMonth } from '@capi/shared/calendar'
import { router, useLocalSearchParams } from 'expo-router'
import { Copy } from 'lucide-react-native'
import { Linking } from 'react-native'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { useAccesses } from '#/assistants/use-accesses'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { shareText } from '#/lib/share-text'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * « Demander à l’IA » (#1059), a half panel (`?phrase=`, `&month=` from a
 * month's page): the question in quotes, then one line per connected
 * assistant that opens it with the question typed. Gemini takes no question
 * in a link: it is handed to the share sheet, like « Copier ». A question
 * carries at most a month, never a figure or a label.
 */
export default function QuestionPanel() {
  const theme = useTheme()
  const { phrase, month } = useLocalSearchParams<{
    phrase?: string
    month?: string
  }>()
  const { states } = useAccesses()
  if (!isAskPhrase(phrase)) return <Sheet>{null}</Sheet>
  const text = askText(phrase, month && isMonth(month) ? { month } : {})
  const connected = ASSISTANTS.filter(({ id }) =>
    states.some((state) => state.connected && state.assistant.id === id),
  )
  const ask = ({ id }: Assistant) => {
    haptic.open()
    const links = askLinks(id, text)
    if (links.length === 0) return void shareText(text)
    void Linking.openURL(links[0].href)
    router.back()
  }
  return (
    <Sheet>
      <PanelPage title={askLabel(phrase)} foot={40}>
        <Card style={{ padding: 16 }}>
          <T size={18.5}>{`«\u00a0${text}\u00a0»`}</T>
        </Card>
        {connected.length > 0 ? (
          <Card accessibilityLabel="Assistants" style={{ paddingVertical: 4 }}>
            {connected.map((assistant) => (
              <Row
                key={assistant.id}
                leading={<AssistantLogo id={assistant.id} size={36} />}
                title={assistant.name}
                amount={
                  askLinks(assistant.id, text).length === 0 && (
                    <T size={16.5} color={theme.muted}>
                      Copier
                    </T>
                  )
                }
                onPress={() => ask(assistant)}
              />
            ))}
          </Card>
        ) : (
          <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
            Aucun assistant connecté
          </T>
        )}
        <Button
          kind="quiet"
          icon={Copy}
          label="Copier"
          onPress={() => {
            haptic.open()
            void shareText(text)
          }}
        />
      </PanelPage>
    </Sheet>
  )
}
