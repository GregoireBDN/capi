import { pendingLine } from '@capi/shared/offline-queue'
import type { PendingEntry } from '@capi/shared/offline-queue'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { correctNext } from '#/lib/offline/mode'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { usePending } from './use-sender'

/**
 * « En attente » (#1353): what was noted without a network and is still on
 * this phone, in no total. A tap corrects it. Nothing when nothing waits.
 */
export function Pending() {
  const pending = usePending()
  const categories = useQuery(categoriesQuery).data ?? []
  if (pending.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>En attente</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {pending.map((entry) => (
          <PendingRow
            key={entry.id}
            entry={entry}
            category={categories.find(
              ({ id }) => id === entry.fields.categoryId,
            )}
          />
        ))}
      </Card>
    </View>
  )
}

function PendingRow({
  entry,
  category,
}: {
  entry: PendingEntry
  category:
    | { name: string; icon: string | null; color: string | null }
    | undefined
}) {
  const theme = useTheme()
  const line = pendingLine(entry, category?.name)
  return (
    <Row
      leading={
        <Disc
          size={44}
          icon={categoryIcon(category?.icon ?? null)}
          color={category?.color ?? null}
        />
      }
      title={line.name}
      subtitle={line.refused ? undefined : line.under}
      note={
        line.refused && (
          <T size={15.5} weight={600} color={theme.destructive}>
            {line.under}
          </T>
        )
      }
      amount={<Amount cents={line.signedCents} />}
      onPress={() => {
        haptic.open()
        correctNext(entry)
        router.push('/ajouter')
      }}
    />
  )
}
