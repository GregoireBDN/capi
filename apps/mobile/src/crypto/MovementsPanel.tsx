import {
  movementAmount,
  movementCoins,
  movementEditable,
  movementLink,
  movementsAbout,
} from '@capi/shared/investment-movements'
import { formatCalendarDate } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { InvestmentMovementDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'
import { AnswerKey } from '#/ui/PanelParts'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import { afterCostChanged, nameCounterpart } from './queries'

/** One movement: from → to, the day and what moved, its euros. */
function MovementRow({
  movement,
  onEdit,
}: {
  movement: InvestmentMovementDto
  /** Its other account can be chosen here. */
  onEdit?: () => void
}) {
  const theme = useTheme()
  const coins = movementCoins(movement)
  const amount = movementAmount(movement)
  const from = movement.from?.name ?? 'à lier'
  const to = movement.to?.name ?? 'à lier'
  const when = [formatCalendarDate(movement.date), coins]
    .filter(Boolean)
    .join(' · ')
  const body = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <View
          style={{
            gap: 6,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <T
            size={17}
            weight={600}
            color={movement.from ? undefined : theme.amber}
          >
            {from}
          </T>
          <ArrowRight size={15} color={theme.muted} />
          <T
            size={17}
            weight={600}
            color={movement.to ? undefined : theme.amber}
          >
            {to}
          </T>
        </View>
        <T size={15.5} color={theme.muted} tabular>
          {when}
        </T>
      </View>
      {amount !== '' && (
        <T size={16.5} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
          {amount}
        </T>
      )}
      {onEdit && <ChevronRight size={20} color={theme.muted} />}
    </>
  )
  const layout = {
    minHeight: 64,
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  const label = [`${from} vers ${to}`, when, amount].filter(Boolean).join(', ')
  return onEdit ? (
    <Press
      sink={0.98}
      accessibilityLabel={`${label}, choisir le compte`}
      onPress={() => {
        haptic.key()
        onEdit()
      }}
      style={layout}
    >
      {body}
    </Press>
  ) : (
    <View accessible accessibilityLabel={label} style={layout}>
      {body}
    </View>
  )
}

/**
 * The other account of a withdrawal or a deposit: one of the owner's other
 * crypto accounts, or none again. Saved at once, then back to the list.
 */
function LinkPage({
  movement,
  onDone,
}: {
  movement: InvestmentMovementDto
  onDone: () => void
}) {
  const accounts = useQuery(accountsQuery)
  const [busy, setBusy] = useState(false)
  const { exchange, linked, direction } = movementLink(movement)
  const choices = (accounts.data ?? []).filter(
    (account) =>
      account.type === 'crypto' &&
      !account.archivedAt &&
      account.id !== exchange?.id,
  )
  async function link(accountId: string | null) {
    if (busy) return
    setBusy(true)
    try {
      await nameCounterpart(movement.id, accountId)
      haptic.done()
      void afterCostChanged()
      onDone()
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
      setBusy(false)
    }
  }
  return (
    <PanelPage
      title={
        direction === 'Vers' ? 'Vers quel compte ?' : 'Depuis quel compte ?'
      }
      about={[formatCalendarDate(movement.date), movementCoins(movement)]
        .filter(Boolean)
        .join(' · ')}
      back={backTo(onDone)}
    >
      {choices.map((account) => (
        <AnswerKey
          key={account.id}
          label={account.name}
          hint={account.id === linked?.id ? 'Compte relié' : undefined}
          disabled={busy}
          onPress={() => void link(account.id)}
        />
      ))}
      {linked !== null && (
        <AnswerKey
          label="Aucun de ces comptes"
          hint="Le mouvement redevient à lier."
          disabled={busy}
          onPress={() => void link(null)}
        />
      )}
    </PanelPage>
  )
}

/**
 * Where a crypto account's money and coins came from and went (#296),
 * newest first: the bank transfers to it, the coins withdrawn to a wallet
 * (with the cost they left with) or received from an exchange. A movement
 * the app could not link opens the choice of its account.
 */
export function MovementsPanel({
  accountId,
  movements,
  writable,
}: {
  accountId: string
  movements: readonly InvestmentMovementDto[]
  writable: boolean
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const edited = movements.find((movement) => movement.id === editing)
  if (edited)
    return <LinkPage movement={edited} onDone={() => setEditing(null)} />
  return (
    <PanelPage title="Mouvements" about={movementsAbout(movements)}>
      <Card style={{ paddingVertical: 4 }}>
        {movements.map((movement) => (
          <MovementRow
            key={movement.id}
            movement={movement}
            onEdit={
              writable && movementEditable(movement, accountId)
                ? () => setEditing(movement.id)
                : undefined
            }
          />
        ))}
      </Card>
    </PanelPage>
  )
}
