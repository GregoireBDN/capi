import DateTimePicker from '@react-native-community/datetimepicker'
import {
  Ban,
  CalendarDays,
  Check,
  FileCheck,
  StickyNote,
} from 'lucide-react-native'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { formatDayMonth } from '@capi/shared/recurring'
import {
  afterNextCharge,
  afterNextLabel,
  endHint,
  endSummary,
  endWhen,
} from '@capi/shared/recurring-page'
import type { EndWhen } from '@capi/shared/recurring-page'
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
import { SettingRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'

const NOTES_MAX = 1000

/** The day chosen, and the three ways to choose it. */
function useEndDay(item: RecurringItemDto, today: string) {
  const afterNext = afterNextCharge(item, today)
  const [endedOn, setEndedOn] = useState(item.endedOn ?? afterNext ?? today)
  const [other, setOther] = useState(endWhen(item, endedOn, today) === 'other')
  const when: EndWhen = other ? 'other' : endWhen(item, endedOn, today)
  const next =
    afterNext && item.nextExpectedDate
      ? [
          {
            value: 'next' as const,
            label: afterNextLabel(item),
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
  const choose = (value: EndWhen) => {
    setOther(value === 'other')
    if (value === 'today') setEndedOn(today)
    if (value === 'next' && afterNext) setEndedOn(afterNext)
  }
  return { endedOn, setEndedOn, other, options, when, choose }
}

/**
 * « Résilier » (#270, short in #1268, one design with the web): three rows,
 * « Fin » (the first day no charge is expected any more; today, after the
 * next charge or any day are a page of their own), a note and the proof.
 * Saved by its own key, at once: a cancellation is not part of the editor's
 * draft.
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
  const [choosing, setChoosing] = useState(false)
  if (choosing) {
    return (
      <DetailPage
        title="Fin"
        back={editing ? 'Retour à la date de fin' : 'Retour à Résilier'}
        onBack={() => setChoosing(false)}
      >
        <Card style={{ padding: 7 }}>
          <ChoiceRows<EndWhen>
            value={when}
            onChange={(value) => {
              choose(value)
              // Another day is picked on the calendar under the rows.
              if (value !== 'other') setChoosing(false)
            }}
            options={options}
          />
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
                if (event.type === 'set' && date)
                  setEndedOn(fromLocalDate(date))
              }}
            />
          </Card>
        )}
      </DetailPage>
    )
  }
  return (
    <DetailPage
      title={editing ? 'Date de fin' : 'Résilier'}
      back={`Retour à ${item.name}`}
      onBack={onBack}
    >
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <ValueRow
          icon={CalendarDays}
          color={theme.chart1}
          label="Fin"
          value={endSummary(item, endedOn, today)}
          onPress={() => setChoosing(true)}
        />
        <TextRow
          icon={StickyNote}
          color={theme.chart5}
          label="Note"
          value={notes}
          maxLength={NOTES_MAX}
          onChange={setNotes}
        />
        {vault &&
          (item.cancellationProofId ? (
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
          ))}
      </Card>
      <T size={15.5} color={theme.muted}>
        {endHint(endedOn, today)}
      </T>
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
