import { formatCents } from '@capi/shared/money'
import type { ComingLine } from '@capi/shared/transfer-recap'
import { Check, HandCoins, Landmark } from 'lucide-react-native'
import { useState } from 'react'
import type { ExpectedRepaymentDto, PayAheadMoneyInDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { linkAdvance, unlinkAdvance } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import type { Act } from './act'
import { Refusal } from './Parts'

/** « Réglé autrement »: no transfer (cash, another app). */
const OTHERWISE = 'otherwise'

/**
 * « Déjà viré ? » (#1038): their transfer, or « Réglé autrement », pays
 * the ticked charges ahead in one tap, taken back from its toast.
 */
export function AdvancePage({
  name,
  ticked,
  moneyIn,
  act,
  onBack,
}: {
  name: string
  ticked: readonly ComingLine<ExpectedRepaymentDto>[]
  moneyIn: readonly PayAheadMoneyInDto[]
  act: Act
  onBack: () => void
}) {
  const theme = useTheme()
  const sum = ticked.reduce((total, line) => total + line.cents, 0)
  const [source, setSource] = useState<string>(
    () =>
      moneyIn.find((row) => row.amountCents >= sum)?.transactionId ?? OTHERWISE,
  )
  const transfer = moneyIn.find((row) => row.transactionId === source)
  const over = transfer ? sum - transfer.amountCents : 0
  return (
    <DetailPage
      title="Déjà viré ?"
      back="Retour au remboursement"
      onBack={onBack}
    >
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={source}
          onChange={setSource}
          options={[
            ...moneyIn.map((row) => ({
              value: row.transactionId,
              label: row.label,
              // The amount stays in sight once chosen.
              note: `${shortDay(row.bookingDate)} · ${formatCents(row.amountCents)}`,
              icon: Landmark,
              color: theme.good,
            })),
            {
              value: OTHERWISE,
              label: 'Réglé autrement',
              icon: HandCoins,
              color: theme.muted,
            },
          ]}
        />
      </Card>
      <Refusal error={act.error} />
      <Button
        icon={Check}
        label={
          over > 0
            ? `${formatCents(over)} de plus que le virement`
            : `Réglé d’avance ${formatCents(sum)}`
        }
        busy={act.busy}
        disabled={sum === 0 || over > 0}
        onPress={() =>
          void act.act(
            () =>
              linkAdvance({
                ...(transfer ? { transactionId: transfer.transactionId } : {}),
                items: ticked.map(({ charge, cents }) => ({
                  recurringItemId: charge.recurringItemId,
                  month: charge.month,
                  amountCents: cents,
                })),
              }),
            (result) => ({
              text: `${formatCents(result.linkedCents)} réglés d’avance par ${name}`,
              undo: () =>
                Promise.all(result.advances.map(({ id }) => unlinkAdvance(id))),
            }),
          )
        }
      />
    </DetailPage>
  )
}
