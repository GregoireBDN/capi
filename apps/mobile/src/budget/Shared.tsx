import { useQuery } from '@tanstack/react-query'
import { Plus, Users, X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { shortAmount } from '@capi/shared/budget'
import { duoBar } from '@capi/shared/figure-bar'
import { formatWholeEuros } from '@capi/shared/money'
import type {
  SharedBudgetMonthDto,
  SharedBudgetSummaryDto,
  SharedLineDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { sharedMonthQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Loading } from '#/home/Quiet'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { Block, Over, Target } from './Block'
import { DuoRowBar } from './DuoRowBar'
import { openSharedBudget, openSharedLine } from './open'
import { answerInvitation } from './queries'

/** « Alex · budget commun »: join it, or decline. */
export function Invitations({
  invitations,
}: {
  invitations: readonly SharedBudgetSummaryDto[]
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState<string | null>(null)
  const answer = (budgetId: string, join: boolean) => {
    haptic.key()
    setBusy(budgetId)
    answerInvitation(budgetId, join)
      .then(() => {
        if (join) haptic.done()
      })
      .catch((failure: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(failure))
      })
      .finally(() => setBusy(null))
  }
  return invitations.map((invitation) => (
    <Card
      key={invitation.id}
      style={{
        borderRadius: 30,
        gap: 10,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={Users} color={theme.primary} size={44} />
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={1}>
          {invitation.partnerName}
        </T>
        <T size={16.5} color={theme.muted} numberOfLines={1}>
          Budget commun
        </T>
      </View>
      <RoundKey
        label={`Refuser le budget commun de ${invitation.partnerName}`}
        icon={X}
        disabled={busy !== null}
        onPress={() => answer(invitation.id, false)}
      />
      <View style={{ minWidth: 124 }}>
        <Button
          label="Rejoindre"
          busy={busy === invitation.id}
          onPress={() => answer(invitation.id, true)}
        />
      </View>
    </Card>
  ))
}

/**
 * A shared budget inside the page (#562, the owner's « A · Section »): a
 * heading « Avec … », then its lines with their two-colour bars, who paid
 * what against the target (the user blue, the other violet).
 */
export function SharedSection({
  budget,
  month,
}: {
  budget: SharedBudgetSummaryDto
  month: string
}) {
  const read = useQuery(sharedMonthQuery(budget.id, month))
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        note={
          budget.state === 'waiting'
            ? `En attente de ${budget.partnerName}`
            : undefined
        }
        lead={<MemberPair me="Toi" partner={budget.partnerName} />}
        onOpen={() => openSharedBudget(budget.id)}
      >
        {`Avec ${budget.partnerName}`}
      </SectionTitle>
      {read.isPending && <Loading />}
      {read.data?.lines.map((line) => (
        <SharedLine
          key={line.id}
          line={line}
          data={read.data}
          onOpen={() =>
            openSharedLine({ budget: budget.id, month, line: line.id })
          }
        />
      ))}
      {read.data?.lines.length === 0 && (
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter une ligne"
          onPress={() => openSharedLine({ budget: budget.id, month })}
        />
      )}
    </View>
  )
}

/** The two members' initials on their colours, overlapping (#562). */
function MemberPair({ me, partner }: { me: string; partner: string }) {
  const theme = useTheme()
  const members = [
    { name: me, color: theme.chart1 },
    { name: partner, color: theme.chart7 },
  ]
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row' }}
    >
      {members.map(({ name, color }, at) => (
        <View
          key={at}
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            marginLeft: at === 0 ? 0 : -6,
            borderWidth: 2,
            borderColor: theme.card,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color,
          }}
        >
          <T
            size={11}
            weight={600}
            color={theme.onPrimary}
            allowFontScaling={false}
          >
            {name.slice(0, 1).toUpperCase()}
          </T>
        </View>
      ))}
    </View>
  )
}

export function SharedLine({
  line,
  data,
  onOpen,
}: {
  line: SharedLineDto
  data: SharedBudgetMonthDto
  onOpen: () => void
}) {
  const over = line.remainingCents < 0
  return (
    <Block
      icon={categoryIcon(line.icon)}
      color={line.color}
      name={line.name}
      label={`${line.name}, ${formatWholeEuros(line.spentCents)} sur ${formatWholeEuros(line.targetCents)}, toi ${formatWholeEuros(line.meCents)}, ${data.partnerName} ${formatWholeEuros(line.partnerCents)}`}
      end={
        over ? (
          <Over amount={shortAmount(line.remainingCents)} />
        ) : (
          <Target amount={shortAmount(line.targetCents)} />
        )
      }
      bar={
        <DuoRowBar
          bar={duoBar({
            meCents: line.meCents,
            partnerCents: line.partnerCents,
            targetCents: line.targetCents,
            me: 'Toi',
            partner: data.partnerName,
          })}
        />
      }
      onPress={onOpen}
    />
  )
}
