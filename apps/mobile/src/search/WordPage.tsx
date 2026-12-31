import { useState } from 'react'
import { View } from 'react-native'
import { unbroken } from '@capi/shared/conversation'
import { nameableGroups } from '@capi/shared/own-words'
import { useTheme } from '#/lib/theme'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'
import { AskDock } from './AskDock'
import { FieldPill, PILL } from '#/ui/FieldPill'
import type { SearchEntry } from './entries'
import { useNameables } from './own-words'
import type { Nameable } from './own-words'
import { Results } from './Results'

/**
 * « « La salle », c'est… » (#1712), a page of the conversation's own panel:
 * the user picks what a word of theirs names, among what they have.
 */
export function WordPage({
  word,
  entries,
  onPick,
  onBack,
}: {
  word: string
  entries: readonly SearchEntry[]
  onPick: (item: Nameable) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const [typed, setTyped] = useState('')
  const [dock, setDock] = useState(PILL.height + 40)
  const groups = nameableGroups(useNameables(entries), typed).map(
    ({ label, items }) => ({ key: label, label, rows: items }),
  )
  return (
    <>
      <PanelPage
        title={unbroken(`« ${word} », c’est…`)}
        back={backTo(onBack, 'Revenir à la conversation')}
        foot={dock + 8}
      >
        <View style={{ marginTop: -12 }}>
          <Results groups={groups} onOpen={onPick} none="Rien à ce nom." />
        </View>
      </PanelPage>
      <AskDock onHeight={setDock}>
        <FieldPill>
          <TextInput
            accessibilityLabel="Chercher"
            placeholder="Un magasin, un compte, un nom…"
            placeholderTextColor={theme.muted}
            maxFontSizeMultiplier={LARGEST_TEXT}
            autoCorrect={false}
            value={typed}
            onChangeText={setTyped}
            style={{
              flex: 1,
              minWidth: 0,
              height: PILL.height,
              fontSize: 18,
              fontFamily: face(400),
              color: theme.foreground,
            }}
          />
        </FieldPill>
      </AskDock>
    </>
  )
}
