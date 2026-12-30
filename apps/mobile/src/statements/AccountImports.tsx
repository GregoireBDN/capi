import { genericErrorMessage } from '@capi/shared/import-errors'
import {
  formatShortPeriod,
  removedWords,
  shortImportLine,
  undoDescription,
} from '@capi/shared/statements'
import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileCheck, Hourglass, Trash2, Undo2 } from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import type { ImportSummaryDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { PalePill } from '#/ui/PalePill'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import type { Group } from './AccountMonths'
import { importQuery, refusal, removeImport } from './queries'

/**
 * An account's imports on its page of Relevés: a preview that waits is a
 * white card of its own (the owner's « Carte blanche, touche bleu pâle »,
 * 2026-12-30, over the beige band), « En attente » in amber over its days,
 * the pale blue « Reprendre » and its bin; then one card of the imports, each
 * with its days, what it added and the key that undoes it, which says first
 * what undoing loses (#371).
 */
export function AccountImports({
  group,
  today,
}: {
  group: Group
  today: string
}) {
  const theme = useTheme()
  const client = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const year = today.slice(0, 4)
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
      toastFailed(genericErrorMessage(refusal(error)))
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
      toastFailed(genericErrorMessage(refusal(error)))
    }
  }

  if (group.imports.length === 0)
    return (
      <T color={theme.muted} style={{ paddingHorizontal: 5 }}>
        Aucun import.
      </T>
    )
  return (
    <View style={{ gap: 12 }}>
      {pending.map((item) => (
        <Card
          key={item.id}
          accessibilityLabel={`Aperçu en attente ${item.fileName}`}
          style={{
            minHeight: 64,
            paddingLeft: 16,
            paddingRight: 8,
            paddingVertical: 8,
            gap: 8,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <View style={{ flex: 1 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Hourglass size={17} color={theme.amber} />
              <T weight={600} color={theme.amber} numberOfLines={1}>
                En attente
              </T>
            </View>
            <T size={15.5} color={theme.muted} tabular numberOfLines={1}>
              {formatShortPeriod(item.periodStart, item.periodEnd, year)}
            </T>
          </View>
          <PalePill
            word="Reprendre"
            label="Reprendre"
            disabled={busyId === item.id}
            onPress={() => {
              haptic.open()
              router.push(`/import/${item.id}`)
            }}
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
        </Card>
      ))}
      {committed.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {committed.map((item) => (
            <View
              key={item.id}
              accessibilityLabel={`Import ${item.fileName}`}
              style={{
                minHeight: 64,
                paddingLeft: 14,
                paddingRight: 8,
                gap: 13,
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
                  {shortImportLine(item, year)}
                </T>
              </View>
              <RoundKey
                icon={Undo2}
                label={`Annuler l’import ${item.fileName}`}
                disabled={busyId === item.id}
                onPress={() => void undo(item)}
              />
            </View>
          ))}
        </Card>
      )}
    </View>
  )
}
