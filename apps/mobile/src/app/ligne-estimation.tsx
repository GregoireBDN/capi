import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import {
  draftOf,
  LINE_LABEL_MAX,
  LINE_STEP_CENTS,
  lineErrors,
  paidBy,
  withLine,
  withoutLine,
} from '@capi/shared/estimate'
import type { EstimateDraft, EstimateLineInput } from '@capi/shared/estimate'
import { formatWholeEuros } from '@capi/shared/money'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { PlannedAmount } from '#/amount/PlannedAmount'
import type { EnvelopeDetailDto, EstimateLineDto } from '#/api/types.gen'
import { IconPage } from '#/envelopes/EditorPages'
import { lineColor } from '#/envelopes/Estimate'
import { PaidPage, usePaidTicks } from '#/envelopes/LinePayments'
import { envelopeQuery, saveEstimate } from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { usePairFits } from '#/ui/KeyPair'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { NameRow, ValueRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/**
 * One line of an envelope's estimate (#940), a half panel on the money
 * panels' model: its icon (a tap changes it), its amount, then its name and
 * « Déjà payé ». ‹ goes back to the envelope, « Supprimer » ends it. Without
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

type Detail = 'icon' | 'paid'

const ROWS = { paddingVertical: 6, paddingHorizontal: 14 }
/** « Enregistrer », and « Supprimer » under it. */
const FOOT = { save: 150, both: 250 }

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
  const typed = useTyped(existing)
  const { label, amount, icon, setIcon, changed } = typed
  const [tried, setTried] = useState(false)
  const [detail, setDetail] = useState<Detail>('icon')
  const [step, setStep] = useState(0)
  const letGo = useUnsaved(changed)
  const { sending, failure, send } = useSave(envelope.id, letGo)
  const cents = parseEurosToCents(amount)
  const errors = lineErrors(label, cents)
  const back = () => setStep(0)
  const ticks = usePaidTicks(envelope.id, back)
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
    detail === 'paid' && ticks.line ? (
      <PaidPage
        line={ticks.line}
        ticked={ticks.ticked}
        color={color}
        onTurn={ticks.turn}
        onBack={back}
      />
    ) : (
      <IconPage
        value={icon}
        color={color}
        back="Retour à la ligne"
        onBack={back}
        onPick={setIcon}
      />
    )
  return (
    <>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        {[
          <LineForm
            key="form"
            typed={typed}
            stored={stored}
            color={color}
            error={tried ? errors.amount : null}
            onIcon={() => open('icon')}
            onPaid={(line) => {
              ticks.start(line)
              open('paid')
            }}
          />,
          // Only while it shows: a field in a page out of sight pulls the pager.
          step === 1 ? page : <View key="none" />,
        ]}
      </PanelPages>
      {step === 1 && detail === 'paid' && (
        <SaveDock label="Valider" busy={ticks.busy} onSave={ticks.save} />
      )}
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

/** The line's card, then its name and « Déjà payé », a line each. */
function LineForm({
  typed,
  stored,
  color,
  error,
  onIcon,
  onPaid,
}: {
  typed: ReturnType<typeof useTyped>
  /** What its expenses paid; none for a new line. */
  stored: EstimateLineDto | undefined
  color: string
  /** What is wrong with the amount. */
  error: string | null
  onIcon: () => void
  onPaid: (line: EstimateLineDto) => void
}) {
  const theme = useTheme()
  return (
    <MoneyPage foot={stored ? FOOT.both : FOOT.save}>
      <MoneyCard
        badge={{ icon: categoryIcon(typed.icon), color }}
        name={typed.label.trim() || 'Nouvelle ligne'}
        onIcon={onIcon}
        onBack={() => router.back()}
      >
        <PlannedAmount
          label="Montant"
          value={typed.amount}
          stepCents={LINE_STEP_CENTS}
          doneCents={stored?.paidCents ?? null}
          color={color}
          error={error}
          autoFocus={false}
          onChange={typed.setAmount}
        />
      </MoneyCard>
      <Card style={ROWS}>
        <NameRow
          color={theme.primary}
          value={typed.label}
          placeholder="Logement"
          maxLength={LINE_LABEL_MAX}
          onChange={typed.setLabel}
        />
        {stored && <PaidRow line={stored} onPress={() => onPaid(stored)} />}
      </Card>
    </MoneyPage>
  )
}

/** « Déjà payé »: by what and how much, the amount alone on a small phone. */
function PaidRow({
  line,
  onPress,
}: {
  line: EstimateLineDto
  onPress: () => void
}) {
  const theme = useTheme()
  const room = usePairFits()
  const paid = paidBy(line.payments)
  const cents = formatWholeEuros(line.paidCents)
  return (
    <ValueRow
      icon={Check}
      color={theme.good}
      label="Déjà payé"
      value={paid ? (room ? paid : '') : 'Choisir'}
      amount={paid ? (room ? `· ${cents}` : cents) : undefined}
      onPress={onPress}
    />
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
