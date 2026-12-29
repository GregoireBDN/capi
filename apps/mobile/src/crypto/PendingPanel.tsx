import { LARGE_AMOUNT_CENTS, parseAmountToCents } from '@capi/shared/amounts'
import { coins } from '@capi/shared/crypto-format'
import {
  answeredText,
  candidateText,
  pendingChoices,
  pendingStepTitle,
  savedText,
  whenText,
} from '@capi/shared/crypto-pending'
import { router } from 'expo-router'
import { ListChecks } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import type {
  AnswerCryptoMovementDto,
  CryptoAnsweredItemDto,
  CryptoPendingItemDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { AnswerKey } from '#/ui/PanelParts'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import {
  afterCostChanged,
  answerMovement,
  clearAnswer,
  nameCounterpart,
  unlinkMovement,
} from './queries'

/** A change that failed says why in a toast; the lists read again after one. */
async function attempt(change: () => Promise<unknown>): Promise<boolean> {
  try {
    await change()
    haptic.done()
    void afterCostChanged()
    return true
  } catch (failure) {
    haptic.refused()
    toastFailed(saveFailure(failure))
    return false
  }
}

/** Takes back the answer just given: by what it was. */
function undoOf(item: CryptoPendingItemDto, body: AnswerCryptoMovementDto) {
  if (body.answer !== 'transfer') return () => clearAnswer(item.movementId)
  // An opening is linked from its exchange's withdrawal: that link goes.
  return item.type === 'opening' && body.counterpartMovementId
    ? () => nameCounterpart(body.counterpartMovementId ?? '', null)
    : () => unlinkMovement(item.movementId)
}

type Step = 'choice' | 'pick' | 'cost'

/**
 * The answers to one movement, one decision a page: what happened (a tap
 * moves on or saves), then the other side or the cost. Every answer can be
 * taken back from its toast.
 */
export function PendingAnswer({ item }: { item: CryptoPendingItemDto }) {
  const theme = useTheme()
  const [step, setStep] = useState<Step>('choice')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const cents = parseAmountToCents(amount)

  async function save(body: AnswerCryptoMovementDto) {
    if (busy) return
    setBusy(true)
    const saved = await attempt(() => answerMovement(item.movementId, body))
    setBusy(false)
    if (!saved) return
    toast({
      text: savedText(item, body),
      action: {
        label: 'Annuler',
        run: () => void attempt(undoOf(item, body)),
      },
    })
    router.back()
  }
  const back = step === 'choice' ? undefined : () => setStep('choice')
  return (
    <>
      <PanelPage
        title={pendingStepTitle(item, step)}
        about={whenText(item)}
        back={backTo(back)}
        foot={step === 'cost' ? 190 : 60}
      >
        {step === 'choice' &&
          pendingChoices(item).map((choice) => (
            <AnswerKey
              key={choice.label}
              label={choice.label}
              hint={choice.hint}
              disabled={busy}
              onPress={() => {
                haptic.key()
                const next = choice.next
                if (typeof next === 'string') setStep(next)
                else void save(next)
              }}
            />
          ))}
        {step === 'pick' &&
          item.candidates.map((candidate) => (
            <AnswerKey
              key={candidate.movementId}
              label={candidateText(candidate, item.symbol)}
              disabled={busy}
              onPress={() =>
                void save({
                  answer: 'transfer',
                  counterpartMovementId: candidate.movementId,
                })
              }
            />
          ))}
        {step === 'cost' && (
          <>
            <View
              style={{
                gap: 10,
                paddingVertical: 8,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AmountField
                label={`Ce que vous ont coûté ces ${coins(item)}`}
                value={amount}
                onChange={setAmount}
                size={48}
                color={theme.foreground}
                autoFocus
                maxCents={LARGE_AMOUNT_CENTS}
              />
              <T
                size={48}
                weight={700}
                color={theme.muted}
                maxFontSizeMultiplier={1}
              >
                €
              </T>
            </View>
            <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
              {`Ce que vous ont coûté ces ${coins(item)}, en euros, frais compris. Il compte dans « Investi » et le résultat de ce compte.`}
            </T>
          </>
        )}
      </PanelPage>
      {step === 'cost' && (
        <SaveDock
          busy={busy}
          disabled={cents === null}
          onSave={() => {
            if (cents !== null)
              void save({ answer: 'bought', costCents: cents })
          }}
        />
      )}
    </>
  )
}

/**
 * The answers already given, newest first, each with « Annuler »: the
 * movement is asked again. An archived account's only show.
 */
export function PendingAnswered({
  answered,
  writable,
}: {
  answered: readonly CryptoAnsweredItemDto[]
  writable: boolean
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  async function undo(item: CryptoAnsweredItemDto) {
    if (busy) return
    setBusy(true)
    const undone = await attempt(() =>
      item.answer === 'transfer'
        ? unlinkMovement(item.movementId)
        : clearAnswer(item.movementId),
    )
    if (undone) toast({ text: 'Réponse annulée' })
    setBusy(false)
  }
  return (
    <PanelPage title="Réponses données">
      {answered.length === 0 ? (
        <EmptyState inline icon={ListChecks} title="Aucune réponse" />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {answered.map((item) => (
            <View
              key={item.movementId}
              style={{
                minHeight: 56,
                gap: 12,
                paddingLeft: 16,
                paddingRight: 6,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <T size={17} style={{ flex: 1, paddingVertical: 8 }}>
                {answeredText(item)}
              </T>
              {writable && (
                <Press
                  disabled={busy}
                  accessibilityLabel={`Annuler : ${answeredText(item)}`}
                  onPress={() => {
                    haptic.key()
                    void undo(item)
                  }}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 10,
                    justifyContent: 'center',
                  }}
                >
                  <T size={16.5} weight={600} color={theme.primary}>
                    Annuler
                  </T>
                </Press>
              )}
            </View>
          ))}
        </Card>
      )}
    </PanelPage>
  )
}
