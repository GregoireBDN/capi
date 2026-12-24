import { Check, MessageCircle, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ReceivableDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { agreeClaim, setSharedTitle } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { TextRow } from '#/ui/SettingRow'
import type { Act } from './act'
import { Hint } from './Parts'

/** Where a shared item stands with the linked person, in a word. */
function sharedState(shared: NonNullable<ReceivableDto['shared']>) {
  if (shared.removed) return 'retiré'
  if (shared.state === 'accepted')
    return shared.notedBy === 'me' ? 'vu' : 'd’accord'
  if (shared.state === 'disputed') return 'contesté'
  return shared.notedBy === 'me' ? 'envoyé' : null
}

/**
 * The shared part of an item (#561). Noted by the other: « D’accord » or
 * « Contester » (with a word for them). Noted by the owner: their answer,
 * and the title they read, which the owner can change.
 */
export function Shared({
  item,
  act,
  onDispute,
}: {
  item: ReceivableDto
  act: Act
  onDispute: () => void
}) {
  const theme = useTheme()
  const shared = item.shared!
  const [title, setTitle] = useState(shared.title)
  const state = sharedState(shared)
  if (shared.notedBy === 'them') {
    return (
      <View style={{ gap: 10 }}>
        <Hint>
          {`Noté par ${shared.otherName}${state ? ` · ${state}` : ''}`}
        </Hint>
        {shared.state === 'disputed' && shared.disputeNote && (
          <Hint>{`Vous avez contesté : « ${shared.disputeNote} »`}</Hint>
        )}
        {!shared.removed && shared.state !== 'accepted' && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                kind="quiet"
                icon={MessageCircle}
                label="Contester"
                onPress={onDispute}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                icon={Check}
                label="D’accord"
                busy={act.busy}
                onPress={() =>
                  void act.act(
                    () => agreeClaim(item.id),
                    () => ({
                      text: `${shared.otherName} verra que vous êtes d’accord`,
                    }),
                  )
                }
              />
            </View>
          </View>
        )}
      </View>
    )
  }
  const changed = title.trim() !== '' && title.trim() !== shared.title
  return (
    <View style={{ gap: 10 }}>
      <Hint>
        {`Partagé avec ${shared.otherName}${state ? ` · ${state}` : ''}`}
      </Hint>
      {shared.state === 'disputed' && shared.disputeNote && (
        <Hint>{`« ${shared.disputeNote} »`}</Hint>
      )}
      <Hint>{`Ce que ${shared.otherName} lit`}</Hint>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <TextRow
          icon={Pencil}
          color={theme.primary}
          label={`Ce que ${shared.otherName} lit`}
          value={title}
          maxLength={80}
          onChange={setTitle}
        />
      </Card>
      {changed && (
        <Button
          kind="quiet"
          icon={Check}
          label="Changer le titre"
          busy={act.busy}
          onPress={() =>
            void act.act(
              () => setSharedTitle(item.id, title.trim()),
              () => ({ text: 'Titre changé', stay: true }),
            )
          }
        />
      )}
    </View>
  )
}
