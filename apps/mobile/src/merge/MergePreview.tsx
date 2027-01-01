import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Merge } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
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
  MergeField,
  MergeKeep,
  MergeOperation,
} from '@capi/shared/transaction-merge'
import type { MergePreviewDto, MergeTransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SaveDock, useDockRoom } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPage } from '#/ui/PanelPage'
import { Refused } from '#/ui/PanelParts'
import { backTo } from '#/ui/PanelTop'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { MergeMark } from './MergeDisc'
import { MergeLine } from './MergeLine'
import {
  mergeErrorMessage,
  mergeOperations,
  mergePreviewQuery,
} from './queries'

/**
 * « Deux en une » (the owner's choice, 2027-01-01): the two lines, then the
 * one operation left with what it takes from the planned one and a choice
 * where both hold something else, then « Fusionner ».
 */
export function MergePreview({
  expected,
  bank,
  onBack,
  onDone,
}: {
  expected: MergeOperation
  bank: MergeOperation
  onBack?: () => void
  onDone: () => void
}) {
  const room = useDockRoom()
  const query = useQuery(mergePreviewQuery(expected.id, bank.id))
  const preview = query.data
  const [picked, setPicked] = useState<MergeChoices>({})
  const choices = preview && { ...firstChoices(preview.conflicts), ...picked }
  const merge = useMerge(onDone)
  const blocked = preview?.blockedBy
  return (
    <>
      <PanelPage
        title={MERGE_WORDS.preview}
        back={backTo(onBack)}
        foot={blocked ? room + 50 : room}
      >
        <View>
          <Card style={{ paddingVertical: 4 }}>
            <MergeLine operation={expected} side="expected" />
            <MergeLine operation={bank} side="bank" />
          </Card>
          <MergeMark />
          <Card style={{ paddingTop: 26, paddingBottom: 8 }}>
            <Kept bank={bank} />
            {preview && choices && (
              <Facts
                preview={preview}
                choices={choices}
                onKeep={(field, keep) =>
                  setPicked({ ...picked, [field]: keep })
                }
              />
            )}
          </Card>
        </View>
        {query.isError && (
          <LoadError
            error={query.error}
            busy={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        )}
      </PanelPage>
      <SaveDock
        icon={Merge}
        label={MERGE_WORDS.merge}
        busy={merge.isPending}
        disabled={!preview || Boolean(blocked)}
        above={<Refused text={blocked ? MERGE_BLOCKED[blocked] : null} />}
        onSave={() =>
          preview &&
          choices &&
          merge.mutate({
            id: expected.id,
            transactionId: bank.id,
            choices: mergeAnswers(preview.conflicts, choices),
          })
        }
      />
    </>
  )
}

const useMerge = (onDone: () => void) =>
  useMutation({
    mutationFn: ({ id, ...body }: MergeTransactionDto & { id: string }) =>
      mergeOperations(id, body),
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

/** The operation left: the bank's name and amount. */
function Kept({ bank }: { bank: MergeOperation }) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 16 }}>
      <T size={21} weight={600} style={{ textAlign: 'center' }}>
        {bank.name}
      </T>
      <T
        size={52}
        weight="figure"
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {formatCents(bank.amountCents).replace(/\u202f/g, '\u00a0')}
      </T>
    </View>
  )
}

/** What it takes from the planned one, a choice where both hold something. */
function Facts({
  preview: { conflicts, takes },
  choices,
  onKeep,
}: {
  preview: MergePreviewDto
  choices: MergeChoices
  onKeep: (field: MergeField, keep: MergeKeep) => void
}) {
  return (
    <>
      {conflicts.map((conflict) => (
        <Conflict
          key={conflict.field}
          conflict={conflict}
          keep={choices[conflict.field] ?? 'expected'}
          onKeep={(keep) => onKeep(conflict.field, keep)}
        />
      ))}
      {mergeFacts(takes).map((fact, index) => (
        <Fact key={index} {...fact} />
      ))}
    </>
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
