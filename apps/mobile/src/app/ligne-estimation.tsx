import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  draftOf,
  LINE_LABEL_MAX,
  LINE_STEP_CENTS,
  lineErrors,
  withLine,
  withoutLine,
} from '@capi/shared/estimate'
import type { EstimateDraft, EstimateLineInput } from '@capi/shared/estimate'
import { PlannedAmount } from '#/amount/PlannedAmount'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { IconPage } from '#/envelopes/EditorPages'
import { lineColor } from '#/envelopes/Estimate'
import { Identity } from '#/envelopes/Identity'
import { LinePayments, PickPaidPage } from '#/envelopes/LinePayments'
import { envelopeQuery, saveEstimate } from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/**
 * One line of an envelope's estimate (#940), a half panel: its icon, name
 * and amount, what was already paid for it, or « Supprimer ». Without
 * `index` it adds a line: the first one starts the estimate, and the target
 * then follows the lines.
 */
export default function EstimateLinePanel() {
  const { id, index } = useLocalSearchParams<{ id: string; index?: string }>()
  const detail = useQuery(envelopeQuery(id))
  return (
    <Sheet>
      {detail.data ? (
        <Line
          envelope={detail.data}
          index={index === undefined ? null : Number(index)}
        />
      ) : (
        detail.isError && (
          <LoadError
            error={detail.error}
            busy={detail.isFetching}
            onRetry={() => void detail.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

/** One save of the whole estimate, then the panel closes on what it did. */
function useSave(envelopeId: string, letGo: () => void) {
  const [sending, setSending] = useState<'save' | 'remove' | null>(null)
  const [failure, setFailure] = useState<string>()
  async function send(
    kind: 'save' | 'remove',
    draft: EstimateDraft,
    text: string,
  ) {
    if (sending) return
    setSending(kind)
    setFailure(undefined)
    try {
      await saveEstimate(envelopeId, draft)
      haptic.done()
      toast({ text })
      letGo()
      router.back()
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setSending(null)
    }
  }
  return { sending, failure, send }
}

type Detail = 'icon' | 'pick'

const FIGURE = { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }

/** What is typed for the line, from what it holds, and whether it differs. */
function useTyped(existing: EstimateLineInput | undefined) {
  const from = {
    label: existing?.label ?? '',
    amount: existing ? centsToInput(existing.amountCents) : '',
    icon: existing?.icon ?? 'tag',
  }
  const [label, setLabel] = useState(from.label)
  const [amount, setAmount] = useState(from.amount)
  const [icon, setIcon] = useState(from.icon)
  const changed =
    label !== from.label || amount !== from.amount || icon !== from.icon
  return { label, amount, icon, setLabel, setAmount, setIcon, changed }
}

function Line({
  envelope,
  index,
}: {
  envelope: EnvelopeDetailDto
  index: number | null
}) {
  const theme = useTheme()
  const draft = draftOf(envelope.estimate)
  const existing = index === null ? undefined : draft.lines[index]
  const stored = index === null ? undefined : envelope.estimate?.lines[index]
  const color = lineColor(index ?? draft.lines.length, theme)
  const { label, amount, icon, setLabel, setAmount, setIcon, changed } =
    useTyped(existing)
  const [tried, setTried] = useState(false)
  const [detail, setDetail] = useState<Detail>('icon')
  const [step, setStep] = useState(0)
  const letGo = useUnsaved(changed)
  const { sending, failure, send } = useSave(envelope.id, letGo)
  const cents = parseEurosToCents(amount)
  const errors = lineErrors(label, cents)
  const back = () => setStep(0)
  const open = (page: Detail) => {
    setDetail(page)
    setStep(1)
  }

  function save() {
    setTried(true)
    if (errors.label || errors.amount || cents === null) return haptic.refused()
    const line = {
      id: existing?.id,
      label: label.trim(),
      icon,
      amountCents: cents,
    }
    void send(
      'save',
      withLine(draft, index, line),
      index === null ? 'Ligne ajoutée' : 'Ligne enregistrée',
    )
  }

  const page =
    detail === 'pick' && stored ? (
      <PickPaidPage envelopeId={envelope.id} line={stored} onBack={back} />
    ) : (
      <IconPage value={icon} color={color} onBack={back} onPick={setIcon} />
    )
  return (
    <>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        {[
          <ScrollView
            key="form"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ROOM}
          >
            <Identity
              icon={icon}
              color={color}
              name={label}
              placeholder="Logement"
              maxLength={LINE_LABEL_MAX}
              onName={setLabel}
              onIcon={() => open('icon')}
            />
            <Card style={FIGURE}>
              <PlannedAmount
                label="Montant"
                value={amount}
                stepCents={LINE_STEP_CENTS}
                doneCents={stored?.paidCents ?? null}
                color={color}
                error={tried ? errors.amount : null}
                autoFocus={false}
                onChange={setAmount}
              />
            </Card>
            {stored && (
              <LinePayments
                envelopeId={envelope.id}
                line={stored}
                onPick={() => open('pick')}
              />
            )}
          </ScrollView>,
          // Only while it shows: a field in a page out of sight pulls the pager.
          step === 1 ? page : <View key="none" />,
        ]}
      </PanelPages>
      {step === 0 && (
        <LineDock
          adding={index === null}
          sending={sending}
          idle={index !== null && !changed}
          said={failure ?? (tried ? errors.label : null)}
          onSave={save}
          onDelete={() => {
            haptic.key()
            if (index !== null)
              void send('remove', withoutLine(draft, index), 'Ligne supprimée')
          }}
        />
      )}
    </>
  )
}

/** « Ajouter » or « Enregistrer », « Supprimer » under it for a stored line. */
function LineDock({
  adding,
  sending,
  idle,
  said,
  onSave,
  onDelete,
}: {
  adding: boolean
  sending: 'save' | 'remove' | null
  /** Nothing changed: nothing to save. */
  idle: boolean
  said: string | null | undefined
  onSave: () => void
  onDelete: () => void
}) {
  const theme = useTheme()
  return (
    <SaveDock
      label={adding ? 'Ajouter' : 'Enregistrer'}
      onSave={onSave}
      onDelete={adding ? undefined : onDelete}
      busy={sending === 'save'}
      disabled={sending !== null || idle}
      above={
        said && (
          <T
            size={16.5}
            color={theme.destructive}
            accessibilityLiveRegion="polite"
            style={{ textAlign: 'center' }}
          >
            {said}
          </T>
        )
      }
    />
  )
}
