import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Merge } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  firstChoices,
  MERGE_BLOCKED,
  MERGE_LABELS,
  MERGE_WORDS,
  mergeAnswers,
  mergeFacts,
  mergeSideText,
} from '@capi/shared/transaction-merge'
import type {
  MergeChoices,
  MergeConflict,
  MergeKeep,
} from '@capi/shared/transaction-merge'
import type { MergePreviewDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { refreshAll } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { SaveDock, useDockRoom } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPage } from '#/ui/PanelPage'
import { Refused } from '#/ui/PanelParts'
import { backTo } from '#/ui/PanelTop'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import {
  mergeErrorMessage,
  mergeOperations,
  mergePreviewQuery,
} from './queries'

/**
 * « Aperçu »: the one operation left, what it takes from the planned one, a
 * choice where both hold something else, then « Fusionner ».
 */
export function MergePreview({
  id,
  bankId,
  onBack,
  onDone,
}: {
  id: string
  bankId: string
  onBack?: () => void
  onDone: () => void
}) {
  const preview = useQuery(mergePreviewQuery(id, bankId))
  if (preview.data)
    return (
      <Loaded
        key={preview.dataUpdatedAt}
        id={id}
        preview={preview.data}
        onBack={onBack}
        onDone={onDone}
      />
    )
  return (
    <PanelPage title={MERGE_WORDS.preview} back={backTo(onBack)}>
      {preview.isError && (
        <LoadError
          error={preview.error}
          busy={preview.isFetching}
          onRetry={() => void preview.refetch()}
        />
      )}
    </PanelPage>
  )
}

function Loaded({
  id,
  preview,
  onBack,
  onDone,
}: {
  id: string
  preview: MergePreviewDto
  onBack?: () => void
  onDone: () => void
}) {
  const room = useDockRoom()
  const { kept, conflicts, takes, blockedBy } = preview
  const [choices, setChoices] = useState<MergeChoices>(() =>
    firstChoices(conflicts),
  )
  const merge = useMutation({
    mutationFn: () =>
      mergeOperations(id, {
        transactionId: kept.id,
        choices: mergeAnswers(conflicts, choices),
      }),
    onSuccess: () => {
      haptic.done()
      toast({ text: MERGE_WORDS.done })
      onDone()
      void refreshAll()
    },
    onError: (error) => {
      haptic.refused()
      toastFailed(mergeErrorMessage(error))
    },
  })
  return (
    <>
      <PanelPage
        title={MERGE_WORDS.preview}
        back={backTo(onBack)}
        foot={blockedBy ? room + 50 : room}
      >
        <Kept preview={preview} />
        {(conflicts.length > 0 || takes.length > 0) && (
          <Card style={{ paddingVertical: 6 }}>
            {conflicts.map((conflict) => (
              <Conflict
                key={conflict.field}
                conflict={conflict}
                keep={choices[conflict.field] ?? 'expected'}
                onKeep={(keep) =>
                  setChoices({ ...choices, [conflict.field]: keep })
                }
              />
            ))}
            {mergeFacts(takes).map((fact, index) => (
              <Fact key={index} {...fact} />
            ))}
          </Card>
        )}
      </PanelPage>
      <SaveDock
        icon={Merge}
        label={MERGE_WORDS.merge}
        busy={merge.isPending}
        disabled={blockedBy !== null}
        above={<Refused text={blockedBy && MERGE_BLOCKED[blockedBy]} />}
        onSave={() => merge.mutate()}
      />
    </>
  )
}

/** The operation left: the bank's name, day and amount, the planned look. */
function Kept({ preview: { kept, expected } }: { preview: MergePreviewDto }) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center' }}>
      <Disc
        icon={categoryIcon(expected.categoryIcon)}
        color={expected.categoryColor}
        solid
        size={80}
      />
      <T size={24} weight={600} style={{ marginTop: 14, textAlign: 'center' }}>
        {kept.name}
      </T>
      <T color={theme.muted}>{formatShortDay(kept.bookingDate)}</T>
      <T
        size={54}
        weight="figure"
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ marginTop: 6 }}
      >
        {formatCents(kept.amountCents).replace(/\u202f/g, '\u00a0')}
      </T>
    </View>
  )
}

const LINE = {
  minHeight: 52,
  gap: 12,
  paddingVertical: 6,
  paddingHorizontal: 16,
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  alignContent: 'center',
  justifyContent: 'space-between',
} as const

function Fact({ label, value }: { label: string; value: string }) {
  const theme = useTheme()
  return (
    <View accessible style={LINE}>
      <T size={18} color={theme.muted} style={{ flexShrink: 1 }}>
        {label}
      </T>
      <T size={18} weight={500} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </T>
    </View>
  )
}

/** Both hold something else: the two values as keys, one ticked. */
function Conflict({
  conflict: { field, expected, bank },
  keep,
  onKeep,
}: {
  conflict: MergeConflict
  keep: MergeKeep
  onKeep: (keep: MergeKeep) => void
}) {
  const theme = useTheme()
  const sides = [
    ['expected', expected],
    ['bank', bank],
  ] as const
  return (
    <View style={LINE}>
      <T size={18} color={theme.muted}>
        {MERGE_LABELS[field]}
      </T>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={MERGE_LABELS[field]}
        style={{
          gap: 7,
          flexShrink: 1,
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}
      >
        {sides.map(([side, values]) => {
          const on = side === keep
          const ink = on ? theme.onPrimary : theme.foreground
          return (
            <Press
              key={side}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                if (on) return
                haptic.choice()
                onKeep(side)
              }}
              style={{
                gap: 6,
                minHeight: 44,
                maxWidth: '100%',
                borderRadius: 22,
                paddingVertical: 6,
                paddingHorizontal: 15,
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: on
                  ? theme.primary
                  : pale(theme.primary, theme.card, theme),
              }}
            >
              {on && <Check size={16} strokeWidth={3} color={ink} />}
              <T
                size={17}
                weight={600}
                color={ink}
                numberOfLines={2}
                style={{ flexShrink: 1 }}
              >
                {mergeSideText(field, values, side)}
              </T>
            </Press>
          )
        })}
      </View>
    </View>
  )
}
