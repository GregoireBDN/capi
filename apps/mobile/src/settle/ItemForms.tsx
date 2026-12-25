import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import {
  daysBefore,
  forgiveHint,
  forgiveLabel,
  freeOn,
  repaymentCandidates,
} from '@capi/shared/owed-item'
import { displayLabel } from '@capi/shared/transaction-labels'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  HandHeart,
  Landmark,
  MessageCircle,
  NotebookPen,
  RotateCw,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { WeekCard } from '#/add/WeekCard'
import type { ReceivableDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { AmountBox } from '#/operations/AmountBox'
import { DetailPage } from '#/operations/DetailPage'
import {
  disputeClaim,
  forgiveItem,
  linkRepayment,
  reclaimItem,
  repaymentTransfersQuery,
  unlinkPayment,
} from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { TextRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import type { Act } from './act'
import { FieldLine, Hint, Refusal } from './Parts'

interface FormProps {
  item: ReceivableDto
  act: Act
  onBack: () => void
}

const BACK = 'Retour à la dépense'

/** « 45 € marqués remboursés », taken back by removing each repayment. */
const repaid = (result: {
  linkedCents: number
  payments: { id: string }[]
}) => ({
  text: `${formatCents(result.linkedCents)} marqués remboursés`,
  undo: () => Promise.all(result.payments.map(({ id }) => unlinkPayment(id))),
})

/**
 * « Virement reçu » (« Virement fait » for what the owner owes): his
 * transfers since a week before the expense with room left, newest first.
 * A tap marks repaid what is left on the item, at most what is free on the
 * transfer.
 */
export function TransferPage({ item, act, onBack }: FormProps) {
  const theme = useTheme()
  const incoming = item.direction === 'owed_to_me'
  const list = useQuery(
    repaymentTransfersQuery(daysBefore(item.bookingDate, 7)),
  )
  const candidates = repaymentCandidates(item, list.data ?? [])
  return (
    <DetailPage
      title={incoming ? 'Virement reçu' : 'Virement fait'}
      back={BACK}
      onBack={onBack}
    >
      {list.isError && !list.data ? (
        <>
          <Hint>Capi ne répond pas.</Hint>
          <Button
            kind="quiet"
            icon={RotateCw}
            label="Réessayer"
            busy={list.isFetching}
            onPress={() => void list.refetch()}
          />
        </>
      ) : list.isPending ? (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 140,
            borderRadius: 24,
            backgroundColor: theme.skeleton,
          }}
        />
      ) : candidates.length === 0 ? (
        <Hint>
          {incoming
            ? 'Aucun virement reçu depuis la dépense. Importez le relevé, ou choisissez « Réglé autrement ».'
            : 'Aucun virement envoyé depuis la dépense. Importez le relevé, ou choisissez « Réglé autrement ».'}
        </Hint>
      ) : (
        <>
          <Hint>Lequel la rembourse ?</Hint>
          <Card style={{ paddingVertical: 4, opacity: act.busy ? 0.5 : 1 }}>
            {candidates.map((transaction) => {
              const cents = Math.min(item.leftCents, freeOn(transaction))
              return (
                <Row
                  key={transaction.id}
                  leading={<Disc icon={Landmark} color={theme.primary} />}
                  title={displayLabel(transaction)}
                  subtitle={`${shortDay(transaction.bookingDate)} · ${formatCents(Math.abs(transaction.amountCents))}`}
                  amount={
                    <T weight={600} tabular color={theme.primary}>
                      {formatCents(cents)}
                    </T>
                  }
                  onPress={() => {
                    haptic.choice()
                    void act.act(
                      () =>
                        linkRepayment({
                          transactionId: transaction.id,
                          items: [
                            { receivableId: item.id, amountCents: cents },
                          ],
                        }),
                      repaid,
                    )
                  }}
                />
              )
            })}
          </Card>
        </>
      )}
      <Refusal error={act.error} />
    </DetailPage>
  )
}

/** What is typed, in cents, and whether it is more than what is left. */
function useAmount(item: ReceivableDto) {
  const all = centsToInput(item.leftCents)
  const [text, setText] = useState(all)
  const cents = parseEurosToCents(text) ?? 0
  const over = cents > item.leftCents
  return { all, text, setText, cents, over, ok: cents > 0 && !over }
}

const tooMuch = (item: ReceivableDto) =>
  `Plus que ce qui reste dû (${formatCents(item.leftCents)})`

/** « Réglé autrement »: cash or in kind, on a day, without a transfer. */
export function OtherwisePage({ item, act, onBack }: FormProps) {
  const theme = useTheme()
  const today = currentDay()
  const amount = useAmount(item)
  const [paidOn, setPaidOn] = useState(today)
  const [note, setNote] = useState('')
  return (
    <DetailPage title="Réglé autrement" back={BACK} onBack={onBack}>
      <Hint>En espèces ou en nature : rien ne passe par vos comptes.</Hint>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <FieldLine label="Montant">
          <AmountBox
            label="Montant"
            value={amount.text}
            onChange={amount.setText}
          />
        </FieldLine>
        <TextRow
          icon={NotebookPen}
          color={theme.muted}
          label="Note (« en espèces »)"
          value={note}
          maxLength={500}
          onChange={setNote}
        />
      </Card>
      {amount.over && <Refusal error={tooMuch(item)} />}
      <WeekCard value={paidOn} today={today} onChange={setPaidOn} />
      <Refusal error={act.error} />
      <Button
        icon={Check}
        label="Enregistrer"
        busy={act.busy}
        disabled={!amount.ok || paidOn > today}
        onPress={() =>
          void act.act(
            () =>
              linkRepayment({
                paidOn,
                ...(note.trim() ? { note: note.trim() } : {}),
                items: [{ receivableId: item.id, amountCents: amount.cents }],
              }),
            repaid,
          )
        }
      />
    </DetailPage>
  )
}

/** What a forgiven amount's toast says, by who lets go. */
function forgivenText(item: ReceivableDto, cents: number): string {
  const gone = formatCents(cents)
  if (item.direction === 'owed_to_me')
    return `${gone} abandonnés : ils reviennent dans vos dépenses`
  return item.income
    ? `${item.contactName} vous laisse ${gone} : ils reviennent dans vos revenus`
    : `${item.contactName} ne veut pas être remboursé de ${gone} : ils sortent de vos dépenses`
}

/**
 * « Je lui laisse » / « Sam me l’offre » (#437): how much of what is left
 * to let go, everything by default (« Tout »); the rest is still claimed.
 */
export function ForgivePage({ item, act, onBack }: FormProps) {
  const theme = useTheme()
  const amount = useAmount(item)
  const [note, setNote] = useState('')
  /** Back to what was let go before this change. */
  const restore = async () => {
    await reclaimItem(item.id)
    if (item.forgivenCents > 0)
      await forgiveItem(item.id, {
        amountCents: item.forgivenCents,
        note: item.forgivenNote,
      })
  }
  return (
    <DetailPage title={forgiveLabel(item)} back={BACK} onBack={onBack}>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <FieldLine label="Montant">
          {amount.text !== amount.all && (
            <TextLink label="Tout" onPress={() => amount.setText(amount.all)} />
          )}
          <AmountBox
            label="Montant abandonné"
            value={amount.text}
            onChange={amount.setText}
          />
        </FieldLine>
        <TextRow
          icon={NotebookPen}
          color={theme.muted}
          label="Note"
          value={note}
          maxLength={500}
          onChange={setNote}
        />
      </Card>
      {amount.over ? (
        <Refusal error={tooMuch(item)} />
      ) : (
        <Hint>{forgiveHint(item, amount.cents)}</Hint>
      )}
      <Refusal error={act.error} />
      <Button
        icon={HandHeart}
        label={
          amount.cents > 0
            ? `Abandonner ${formatCents(amount.cents)}`
            : 'Abandonner'
        }
        busy={act.busy}
        disabled={!amount.ok}
        onPress={() =>
          void act.act(
            () =>
              forgiveItem(item.id, {
                amountCents: amount.cents,
                note: note.trim() || null,
              }),
            () => ({
              text: forgivenText(item, amount.cents),
              undo: restore,
            }),
          )
        }
      />
    </DetailPage>
  )
}

/** « Contester »: a word for the one who noted it. */
export function DisputePage({
  otherName,
  was,
  act,
  onBack,
  onSend,
}: {
  otherName: string
  /** The word sent before, to change. */
  was: string | null
  act: Act
  onBack: () => void
  onSend: (note: string) => Promise<unknown>
}) {
  const [note, setNote] = useState(was ?? '')
  return (
    <DetailPage title="Contester" back="Retour" onBack={onBack}>
      <TextField
        icon={MessageCircle}
        label={`Un mot pour ${otherName}`}
        value={note}
        maxLength={300}
        multiline
        onChange={setNote}
      />
      <Refusal error={act.error} />
      <Button
        icon={MessageCircle}
        label={`Envoyer à ${otherName}`}
        busy={act.busy}
        disabled={note.trim() === ''}
        onPress={() =>
          void act.act(
            () => onSend(note.trim()),
            () => ({ text: `Envoyé à ${otherName}` }),
          )
        }
      />
    </DetailPage>
  )
}

/** The item's own « Contester ». */
export const disputeItem = (item: ReceivableDto) => (note: string) =>
  disputeClaim(item.id, note)
