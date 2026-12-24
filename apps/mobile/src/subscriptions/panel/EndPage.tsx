import DateTimePicker from '@react-native-community/datetimepicker'
import { Ban, Check, FileCheck, StickyNote } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { addDays } from '@capi/shared/days'
import { formatDayMonth } from '@capi/shared/recurring'
import { afterNextCharge } from '@capi/shared/recurring-page'
import type { Receipt } from '#/add/receipt'
import { ReceiptRow } from '#/add/ReceiptRow'
import type { RecurringItemDto } from '#/api/types.gen'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { SettingRow, TextRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'

const NOTES_MAX = 1000

type When = 'today' | 'next' | 'other'

/** The day chosen, and the three ways to choose it. */
function useEndDay(item: RecurringItemDto, today: string) {
  const afterNext = afterNextCharge(item, today)
  const [endedOn, setEndedOn] = useState(item.endedOn ?? afterNext ?? today)
  const [other, setOther] = useState(endedOn !== today && endedOn !== afterNext)
  let when: When = 'other'
  if (!other && endedOn === today) when = 'today'
  else if (!other && endedOn === afterNext) when = 'next'
  const next =
    afterNext && item.nextExpectedDate
      ? [
          {
            value: 'next' as const,
            label: item.termMonths
              ? 'Au renouvellement'
              : 'Après la prochaine échéance',
            note: formatDayMonth(item.nextExpectedDate, today),
          },
        ]
      : []
  const options = [
    { value: 'today' as const, label: 'Aujourd’hui' },
    ...next,
    {
      value: 'other' as const,
      label: 'Un autre jour',
      note: other ? formatDayMonth(endedOn, today) : undefined,
    },
  ]
  const choose = (value: When) => {
    setOther(value === 'other')
    if (value === 'today') setEndedOn(today)
    if (value === 'next' && afterNext) setEndedOn(afterNext)
  }
  return { endedOn, setEndedOn, other, options, when, choose }
}

/**
 * « Résilier » (#270): the first day no charge is expected any more, today,
 * after the next charge or any day, and a note. Saved by its own key, at
 * once: a cancellation is not part of the editor's draft.
 */
export function EndPage({
  item,
  today,
  busy,
  onBack,
  onSave,
}: {
  item: RecurringItemDto
  today: string
  busy: boolean
  onBack: () => void
  /** With the proof picked, filed once the end is saved. */
  onSave: (
    end: { endedOn: string; notes: string | null },
    proof: Receipt | null,
  ) => void
}) {
  const theme = useTheme()
  const { endedOn, setEndedOn, other, options, when, choose } = useEndDay(
    item,
    today,
  )
  const [notes, setNotes] = useState(item.notes ?? '')
  const [proof, setProof] = useState<Receipt | null>(null)
  const vault = useModules()('documents')
  const editing = item.endedOn !== null
  return (
    <DetailPage
      title={editing ? 'Date de fin' : 'Résilier'}
      back={`Retour à ${item.name}`}
      onBack={onBack}
    >
      <T size={16.5} color={theme.muted}>
        {item.termMonths
          ? 'Payé jusqu’à son renouvellement : il n’est pas renouvelé, puis sort de la prévision et des totaux.'
          : 'À partir de la date de fin, plus aucun prélèvement n’est attendu : il sort de la prévision et des totaux.'}
      </T>
      <Card style={{ padding: 7 }}>
        <ChoiceRows<When> value={when} onChange={choose} options={options} />
      </Card>
      {other && Platform.OS !== 'web' && (
        <Card style={{ padding: 8 }}>
          <DateTimePicker
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            locale="fr-FR"
            accentColor={theme.primary}
            themeVariant={theme.dark ? 'dark' : 'light'}
            value={toLocalDate(endedOn)}
            onChange={(event, date) => {
              if (event.type === 'set' && date) setEndedOn(fromLocalDate(date))
            }}
          />
        </Card>
      )}
      <T size={15.5} color={theme.muted}>
        {endedOn <= today
          ? 'Il sort des totaux dès maintenant.'
          : `Dernier jour compté : ${formatDayMonth(addDays(endedOn, -1), today)}`}
      </T>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <TextRow
          icon={StickyNote}
          color={theme.chart5}
          label="Note"
          value={notes}
          maxLength={NOTES_MAX}
          onChange={setNotes}
        />
      </Card>
      {vault && (
        <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
          {item.cancellationProofId ? (
            <SettingRow icon={FileCheck} color={theme.chart3}>
              <View style={{ flex: 1 }}>
                <T size={18}>Preuve</T>
                <T size={15.5} color={theme.muted}>
                  Gardée dans Documents
                </T>
              </View>
            </SettingRow>
          ) : (
            <ReceiptRow
              label="Preuve"
              removeLabel="Retirer la preuve"
              receipt={proof}
              onChange={setProof}
            />
          )}
        </Card>
      )}
      <Button
        kind={editing ? 'solid' : 'danger'}
        icon={editing ? Check : Ban}
        label={editing ? 'Enregistrer la date' : `Résilier ${item.name}`}
        busy={busy}
        onPress={() => onSave({ endedOn, notes: notes.trim() || null }, proof)}
      />
    </DetailPage>
  )
}
