import { currentDay } from '@capi/shared/calendar'
import { genericErrorMessage } from '@capi/shared/import-errors'
import {
  formatShortPeriod,
  groupByAccount,
  importLine,
  importsStatus,
  removedWords,
  undoDescription,
} from '@capi/shared/statements'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileCheck, Hourglass, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, ScrollView, View } from 'react-native'
import type { ImportSummaryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import {
  importQuery,
  importsQuery,
  refusal,
  removeImport,
} from '#/statements/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { RoundKey } from '#/ui/RoundKey'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { toast } from '#/ui/Toast'

/**
 * An account's imports (`?account=`), one half panel: a preview that waits
 * with « Reprendre », then each import with its days, what it added and
 * « Annuler », which says first what undoing loses (#371).
 */
export default function AccountImportsPanel() {
  const theme = useTheme()
  const { account } = useLocalSearchParams<{ account: string }>()
  const client = useQueryClient()
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const [busyId, setBusyId] = useState<string | null>(null)
  const failed = accounts.isError ? accounts : history.isError ? history : null
  if (!accounts.data || !history.data)
    return (
      <Sheet>
        {failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )}
      </Sheet>
    )
  const today = currentDay()
  const year = today.slice(0, 4)
  const group = groupByAccount(accounts.data, history.data).find(
    ({ id }) => id === account,
  )
  if (!group) return <Sheet>{null}</Sheet>
  const icon = ACCOUNT_ICONS[group.type]
  const { last } = importsStatus(group, today)
  const pending = group.imports.filter((item) => item.status === 'pending')
  const committed = group.imports.filter((item) => item.status === 'committed')

  const remove = async (item: ImportSummaryDto) => {
    setBusyId(item.id)
    try {
      const result = await removeImport(item.id)
      haptic.done()
      toast({ text: removedWords(result) })
    } catch (error) {
      haptic.refused()
      toast({ text: genericErrorMessage(refusal(error)) })
    } finally {
      setBusyId(null)
    }
  }
  /** What undoing loses is counted first (#371), then asked. */
  const undo = async (item: ImportSummaryDto) => {
    haptic.key()
    setBusyId(item.id)
    try {
      const detail = await client.fetchQuery(importQuery(item.id))
      const words = undoDescription({
        fileName: detail.fileName,
        accountName: detail.accountName,
        inserted: detail.counts.inserted,
        edited: detail.undo?.editedCount ?? 0,
        absorbed: detail.undo?.absorbedManualCount ?? 0,
      })
      setBusyId(null)
      // A browser has no such question: that build is for screenshots only.
      if (Platform.OS === 'web') return void remove(item)
      Alert.alert('Annuler cet import ?', words, [
        { text: 'Conserver', style: 'cancel' },
        {
          text: 'Annuler l’import',
          style: 'destructive',
          onPress: () => void remove(item),
        },
      ])
    } catch (error) {
      setBusyId(null)
      haptic.refused()
      toast({ text: genericErrorMessage(refusal(error)) })
    }
  }
  const resume = (item: ImportSummaryDto) => {
    haptic.open()
    // The panel leaves before the preview's page comes: never one over it.
    router.back()
    router.push(`/import/${item.id}`)
  }

  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 60,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <Disc icon={icon.icon} color={theme[icon.tone]} size={48} />
          <View style={{ flex: 1 }}>
            <T size={22} weight={600} accessibilityRole="header">
              {group.name}
            </T>
            <T size={16.5} color={theme.muted}>
              {last ? `Dernier import le ${last}` : 'Aucun import'}
            </T>
          </View>
        </View>

        {pending.map((item) => (
          <View
            key={item.id}
            accessibilityLabel={`Aperçu en attente ${item.fileName}`}
            style={{
              minHeight: 60,
              borderRadius: 22,
              paddingLeft: 16,
              paddingRight: 8,
              gap: 10,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: mix(theme.warning, theme.panel, 0.16),
            }}
          >
            <Hourglass size={20} color={theme.amber} />
            <View style={{ flex: 1 }}>
              <T weight={600} numberOfLines={1}>
                En attente
              </T>
              <T size={15.5} color={theme.muted} tabular numberOfLines={1}>
                {formatShortPeriod(item.periodStart, item.periodEnd, year)}
              </T>
            </View>
            <TextLink
              label="Reprendre"
              disabled={busyId === item.id}
              onPress={() => resume(item)}
            />
            <RoundKey
              icon={Trash2}
              label="Supprimer l’aperçu"
              disabled={busyId === item.id}
              onPress={() => {
                haptic.key()
                void remove(item)
              }}
            />
          </View>
        ))}

        {committed.map((item) => (
          <Card
            key={item.id}
            accessibilityLabel={`Import ${item.fileName}`}
            style={{
              minHeight: 64,
              borderRadius: 24,
              paddingLeft: 12,
              paddingRight: 6,
              gap: 12,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Disc icon={FileCheck} color={theme.good} />
            <View style={{ flex: 1 }}>
              <T weight={500} numberOfLines={1}>
                {formatShortPeriod(item.periodStart, item.periodEnd, year)}
              </T>
              <T size={15.5} color={theme.muted} tabular numberOfLines={1}>
                {importLine(item, year)}
              </T>
            </View>
            <Button
              kind="danger"
              label="Annuler"
              busy={busyId === item.id}
              onPress={() => void undo(item)}
            />
          </Card>
        ))}

        {group.imports.length === 0 && (
          <T color={theme.muted} style={{ textAlign: 'center', padding: 20 }}>
            Aucun import.
          </T>
        )}
      </ScrollView>
    </Sheet>
  )
}
