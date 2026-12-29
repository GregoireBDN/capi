import { currentDay } from '@capi/shared/calendar'
import { genericErrorMessage } from '@capi/shared/import-errors'
import { formatShortDay } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { Columns3, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import type { ImportProfileDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { formatsQuery, refusal, removeFormat } from '#/statements/queries'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * « Formats enregistrés » (#431, #1504), a half panel opened from Relevés:
 * the formats given to files no reader knew, each with the day it last
 * read one and a bin. A format forgotten asks its columns again at its next
 * file; the imports already made stay.
 */
export default function SavedFormats() {
  const theme = useTheme()
  const formats = useQuery(formatsQuery)
  const [removing, setRemoving] = useState<string | null>(null)
  const year = currentDay().slice(0, 4)

  const remove = (format: ImportProfileDto) =>
    ask({
      title: 'Supprimer ce format ?',
      about: `Les prochains fichiers de « ${format.name} » redemanderont leurs colonnes. Les imports déjà faits restent.`,
      action: 'Supprimer',
      run: () => {
        setRemoving(format.id)
        removeFormat(format.id)
          .then(() => {
            haptic.done()
            toast({ text: `Format supprimé · ${format.name}` })
          })
          .catch((failure: unknown) => {
            haptic.refused()
            toastFailed(genericErrorMessage(refusal(failure)))
          })
          .finally(() => setRemoving(null))
      },
    })

  if (formats.isError && !formats.data)
    return (
      <Sheet>
        <LoadError
          error={formats.error}
          busy={formats.isFetching}
          onRetry={() => void formats.refetch()}
        />
      </Sheet>
    )
  const list = formats.data ?? []
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 40,
          gap: 16,
        }}
      >
        <T size={22} weight={600} accessibilityRole="header">
          Formats enregistrés
        </T>
        {formats.data && list.length === 0 ? (
          <EmptyState
            icon={Columns3}
            title="Aucun format enregistré"
            note="Un fichier que Capi ne connaît pas demande ses colonnes une fois"
          />
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {list.map((format) => (
              <Row
                key={format.id}
                leading={<Disc icon={Columns3} color={theme.primary} />}
                title={format.name}
                subtitle={
                  format.lastUsedAt
                    ? `Lu le ${formatShortDay(format.lastUsedAt.slice(0, 10), year)}`
                    : 'Jamais utilisé'
                }
                trailing={
                  <RoundKey
                    label={`Supprimer le format ${format.name}`}
                    icon={Trash2}
                    disabled={removing !== null}
                    onPress={() => remove(format)}
                  />
                }
              />
            ))}
          </Card>
        )}
      </ScrollView>
    </Sheet>
  )
}
