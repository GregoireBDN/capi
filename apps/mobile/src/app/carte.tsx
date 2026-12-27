import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { cardAccounts } from '@capi/shared/captures'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import type { AccountDto, CaptureCardDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { captureCardsQuery, forgetCard, moveCard } from '#/capture/queries'
import { PanelNote } from '#/envelopes/PanelNote'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * A card the shortcut named (`?id=`, #1018; the half panel of #1287): the
 * account it pays from, one row each, kept by « Enregistrer » (its lines
 * still « à confirmer » follow), or « Oublier la carte » (its next payment
 * asks again).
 */
export default function CardPanel() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const cards = useQuery(captureCardsQuery)
  const accounts = useQuery(accountsQuery)
  const card = cards.data?.find((one) => one.id === id)
  const failed = cards.isError ? cards : accounts.isError ? accounts : null
  return (
    <Sheet>
      {card && accounts.data ? (
        <CardAccount card={card} accounts={cardAccounts(accounts.data)} />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function CardAccount({
  card,
  accounts,
}: {
  card: CaptureCardDto
  accounts: readonly AccountDto[]
}) {
  const theme = useTheme()
  const [accountId, setAccountId] = useState(card.accountId)
  const changed = accountId !== card.accountId
  const letGo = useUnsaved(changed)
  const { busy, failure, save } = usePanelSave(letGo)
  return (
    <>
      <PanelPage title={card.name} titleLines={2} foot={180}>
        <T size={16.5} color={theme.muted}>
          {CAPTURE_WORDS.cardAccount}
        </T>
        <Card style={{ padding: 6 }}>
          <ChoiceRows
            value={accountId}
            onChange={setAccountId}
            options={accounts.map((account) => ({
              value: account.id,
              label: account.name,
              icon: ACCOUNT_ICONS[account.type].icon,
              color: theme[ACCOUNT_ICONS[account.type].tone],
            }))}
          />
        </Card>
      </PanelPage>
      <SaveDock
        onSave={() =>
          void save(() => moveCard(card.id, accountId), CAPTURE_WORDS.moved)
        }
        onDelete={() =>
          void save(() => forgetCard(card.id), CAPTURE_WORDS.forgotten)
        }
        deleteLabel={CAPTURE_WORDS.forget}
        busy={busy}
        disabled={!changed}
        above={<PanelNote>{failure}</PanelNote>}
      />
    </>
  )
}
