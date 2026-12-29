import { useQuery } from '@tanstack/react-query'
import { Check, Plus, Search, X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { displayLabel } from '@capi/shared/transaction-labels'
import type { EstimateLineDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toastFailed } from '#/ui/Toast'
import { linkPayment, paidPickQuery, unlinkPayment } from './queries'

/** One request at a time; a failure is said in a toast. */
function useSend() {
  const [busy, setBusy] = useState(false)
  async function send(run: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await run()
      haptic.done()
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    }
    setBusy(false)
  }
  return { busy, send }
}

/**
 * « Déjà payé » in an estimate line's panel (after #940): the expenses paid
 * for it, ✕ stops counting one, and « Une dépense payée » turns to the page
 * where one is picked. The owner's part counts, and the envelope's money
 * need not have paid it.
 */
export function LinePayments({
  envelopeId,
  line,
  onPick,
}: {
  envelopeId: string
  line: EstimateLineDto
  onPick: () => void
}) {
  const theme = useTheme()
  const { busy, send } = useSend()
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Déjà payé</SectionTitle>
      {line.payments.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {line.payments.map((payment) => (
            <Row
              key={payment.transactionId}
              leading={<Disc icon={Check} color={theme.good} />}
              title={payment.label}
              subtitle={shortDay(payment.bookingDate)}
              amount={formatWholeEuros(payment.paidCents)}
              trailing={
                <RoundKey
                  label={`Ne plus compter ${payment.label}`}
                  icon={X}
                  disabled={busy}
                  onPress={() => {
                    haptic.key()
                    void send(() =>
                      unlinkPayment(envelopeId, payment.transactionId),
                    )
                  }}
                />
              }
            />
          ))}
        </Card>
      )}
      <Press
        sink={0.98}
        accessibilityLabel="Ajouter une dépense payée"
        onPress={() => {
          haptic.open()
          onPick()
        }}
        style={{
          minHeight: 52,
          gap: 13,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={Plus} color={theme.primary} />
        <T size={18} weight={600} color={theme.primary}>
          Une dépense payée
        </T>
      </Press>
    </View>
  )
}

/** The latest expenses, searchable; a tap counts one as paid for the line. */
export function PickPaidPage({
  envelopeId,
  line,
  onBack,
}: {
  envelopeId: string
  line: EstimateLineDto
  onBack: () => void
}) {
  const theme = useTheme()
  const [search, setSearch] = useState('')
  const expenses = useQuery(paidPickQuery(search.trim()))
  const { busy, send } = useSend()
  const counted = new Set(line.payments.map((own) => own.transactionId))
  const rows = (expenses.data ?? []).filter(({ id }) => !counted.has(id))
  return (
    <DetailPage
      title="Une dépense payée"
      back={`Retour à ${line.label}`}
      onBack={onBack}
    >
      <TextField
        icon={Search}
        label="Chercher une dépense"
        value={search}
        onChange={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {rows.length > 0 ? (
        <Card style={{ paddingVertical: 4 }}>
          {rows.map((expense) => (
            <Row
              key={expense.id}
              title={displayLabel(expense)}
              subtitle={shortDay(expense.bookingDate)}
              amount={formatWholeEuros(-expense.amountCents)}
              onPress={() => {
                if (busy) return
                void send(async () => {
                  await linkPayment(envelopeId, line.id, expense.id)
                  onBack()
                })
              }}
            />
          ))}
        </Card>
      ) : (
        expenses.data && (
          <T size={16.5} color={theme.muted}>
            Aucune dépense.
          </T>
        )
      )}
    </DetailPage>
  )
}
