import { QUESTIONS } from '@capi/shared/questions'
import {
  formatRate,
  parseRate,
  RATE_MAX_BPS,
  rateDraft,
  rateFacts,
  rateInput,
  rateSince,
  rateStep,
  saysNothingNew,
} from '@capi/shared/savings-interest'
import type { RateFrom } from '@capi/shared/savings-interest'
import { useState } from 'react'
import { View } from 'react-native'
import { accountBadge } from '#/amount/account-badge'
import { MoneyForm } from '#/amount/MoneyForm'
import type { AccountDto, AccountInterestDto } from '#/api/types.gen'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { removeRate, saveRate } from './queries'

/**
 * The rate of a savings account (#2001): a rate and the day it starts, which
 * may be later this year. The rates typed before are under it: a tap opens
 * one to correct or delete it. The web's `RateSheet`.
 */
export function RateForm({
  account,
  interest: { rates, paidOn },
  today,
  onDone,
}: {
  account: AccountDto
  interest: AccountInterestDto
  today: string
  onDone: () => void
}) {
  const theme = useTheme()
  const [draft, setDraft] = useState(() => rateDraft(rates, today))
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const setRate = (rate: string) => setDraft((before) => ({ ...before, rate }))
  const bps = parseRate(draft.rate)
  const saved = rates.find((rate) => rate.effectiveFrom === draft.day)

  async function run(change: () => Promise<unknown>, said: string) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    try {
      await change()
      haptic.done()
      void refreshAll()
      toast({ text: said })
      onDone()
    } catch (failure) {
      haptic.refused()
      setRefusal(saveFailure(failure))
      setBusy(false)
    }
  }

  return (
    <MoneyForm
      badge={accountBadge(account.type, theme)}
      name={account.name}
      gesture="Taux par an"
      facts={rateFacts(account.balanceCents, draft.rate)}
      amount={{
        label: 'Taux par an, en pour cent',
        value: draft.rate,
        onChange: setRate,
        autoFocus: rates.length === 0,
        rate: { maxCents: RATE_MAX_BPS, step: rateStep(draft.rate, setRate) },
      }}
      day={{
        label: 'Depuis le',
        value: draft.day,
        onChange: (day) => setDraft((before) => ({ ...before, day })),
        today,
        max: paidOn,
      }}
      refusal={refusal}
      more={
        rates.some((rate) => rate.effectiveFrom !== draft.day) && (
          <RateList
            rates={rates}
            today={today}
            onOpen={(rate) =>
              setDraft({ rate: rateInput(rate.bps), day: rate.effectiveFrom })
            }
          />
        )
      }
      save={{
        busy,
        disabled: bps === null || saysNothingNew(rates, draft.day, bps),
        onSave: () =>
          bps !== null &&
          void run(
            () => saveRate(account.id, draft.day, bps),
            `Taux : ${formatRate(bps)}`,
          ),
        onDelete: saved
          ? () =>
              ask({
                question: QUESTIONS.rate(formatRate(saved.bps)),
                run: () =>
                  void run(
                    () => removeRate(account.id, saved.effectiveFrom),
                    'Taux supprimé',
                  ),
              })
          : undefined,
      }}
    />
  )
}

/** Every rate typed, the latest first, a card each. */
function RateList({
  rates,
  today,
  onOpen,
}: {
  rates: readonly RateFrom[]
  today: string
  onOpen: (rate: RateFrom) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 8 }}>
      {rates.map((rate) => (
        <Card key={rate.effectiveFrom}>
          <Press
            sink={0.98}
            accessibilityLabel={`${rateSince(rate.effectiveFrom, today)}, ${formatRate(rate.bps)}`}
            onPress={() => {
              haptic.choice()
              onOpen(rate)
            }}
            style={{
              minHeight: 48,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <T size={17} color={theme.muted}>
              {rateSince(rate.effectiveFrom, today)}
            </T>
            <T size={17} weight={600} tabular>
              {formatRate(rate.bps)}
            </T>
          </Press>
        </Card>
      ))}
    </View>
  )
}
