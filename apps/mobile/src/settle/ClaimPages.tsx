import { formatCents } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Check, Link2, MessageCircle, Sparkles } from 'lucide-react-native'
import { View } from 'react-native'
import type { ExpenseGuessDto, PendingClaimDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import {
  agreePendingClaim,
  claimExpensesQuery,
  linkPendingClaim,
} from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import type { Act } from './act'
import { Hint, Refusal } from './Parts'
import { PanelPage } from '#/ui/PanelPage'

/** The pages a note's panel turns to. */
export type ClaimScreen = 'others' | 'dispute'

function ExpenseRow({ expense }: { expense: ExpenseGuessDto }) {
  const theme = useTheme()
  return (
    <Row
      leading={
        <Disc
          icon={categoryIcon(expense.categoryIcon)}
          color={expense.categoryColor}
        />
      }
      title={expense.label}
      subtitle={shortDay(expense.bookingDate)}
      amount={
        <T weight={600} tabular>
          {formatCents(expense.amountCents)}
        </T>
      }
      trailing={<Check size={22} color={theme.primary} strokeWidth={3} />}
    />
  )
}

/**
 * What a linked person noted as owed to the owner, not on one of his
 * expenses yet (the owner's « C · Capi trouve », #705): the likeliest of
 * his expenses is proposed; « D’accord » puts the note on it, « Une
 * autre » lists the others, « Contester » sends a word. Without any
 * expense, « D’accord » answers and the row stays « à relier ».
 */
export function ClaimPage({
  claim,
  contactName,
  picked,
  act,
  onOpen,
}: {
  claim: PendingClaimDto
  /** The owner's name for them, as on the page. */
  contactName: string
  picked: ExpenseGuessDto | null
  act: Act
  onOpen: (screen: ClaimScreen) => void
}) {
  const theme = useTheme()
  const answered = claim.state !== 'new'
  const open = (screen: ClaimScreen) => () => {
    haptic.open()
    onOpen(screen)
  }
  return (
    <PanelPage title={claim.title}>
      <Card accessible style={{ padding: 16, gap: 2 }}>
        <T size={16.5} color={theme.muted}>
          {`${contactName} vous doit`}
        </T>
        <T size={36} weight="figure" tabular color={theme.good}>
          {formatCents(claim.amountCents)}
        </T>
        <T size={16.5} color={theme.muted}>
          {`Noté par ${claim.otherName} le ${shortDay(claim.bookedOn)}`}
        </T>
      </Card>
      {claim.state === 'disputed' && claim.disputeNote && (
        <Hint>{`Vous avez contesté : « ${claim.disputeNote} »`}</Hint>
      )}
      <View style={{ gap: 8 }}>
        <View
          style={{
            gap: 6,
            paddingHorizontal: 6,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Sparkles size={16} color={theme.muted} />
          <T
            size={16}
            weight={600}
            color={theme.muted}
            accessibilityRole="header"
          >
            Votre dépense ?
          </T>
        </View>
        {picked ? (
          <Card style={{ paddingVertical: 4 }}>
            <ExpenseRow expense={picked} />
          </Card>
        ) : (
          <Hint>Aucune trouvée pour l’instant</Hint>
        )}
        <TextLink label="Une autre" onPress={open('others')} />
      </View>
      <Refusal error={act.error} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            icon={MessageCircle}
            label="Contester"
            onPress={open('dispute')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            icon={picked ? Link2 : Check}
            label={answered ? 'Relier' : 'D’accord'}
            busy={act.busy}
            disabled={answered && !picked}
            onPress={() =>
              void act.act(
                async () => {
                  if (picked)
                    await linkPendingClaim(claim.claimId, picked.transactionId)
                  else await agreePendingClaim(claim.claimId)
                },
                () => ({
                  text: picked
                    ? `Relié à ${picked.label}`
                    : `Accord envoyé à ${claim.otherName}`,
                }),
              )
            }
          />
        </View>
      </View>
    </PanelPage>
  )
}

/** « Une autre »: his other expenses a week around its day. */
export function ClaimExpensesPage({
  claimId,
  picked,
  onPick,
  onBack,
}: {
  claimId: string
  picked: ExpenseGuessDto | null
  onPick: (expense: ExpenseGuessDto) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const list = useQuery(claimExpensesQuery(claimId))
  const expenses = list.data ?? []
  return (
    <DetailPage title="Votre dépense" back="Retour" onBack={onBack}>
      {list.isPending ? (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 140,
            borderRadius: 24,
            backgroundColor: theme.skeleton,
          }}
        />
      ) : expenses.length === 0 ? (
        <Hint>Aucune dépense à moins d’une semaine. Importez le relevé.</Hint>
      ) : (
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={picked?.transactionId ?? null}
            onChange={(id) => {
              const expense = expenses.find((one) => one.transactionId === id)
              if (expense) onPick(expense)
            }}
            options={expenses.map((expense) => ({
              value: expense.transactionId,
              label: expense.label,
              note: shortDay(expense.bookingDate),
              icon: categoryIcon(expense.categoryIcon),
              color: expense.categoryColor ?? theme.muted,
              cents: expense.amountCents,
            }))}
          />
        </Card>
      )}
    </DetailPage>
  )
}
