import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { toast } from 'sonner'
import type { AccountDto, CaptureCardDto } from '#/api/types.gen'
import { ChoiceList } from '#/components/envelopes'
import { HalfFormSheet } from '#/components/sheets'
import { AccountTypeBadge } from '#/components/transactions'
import { forgetCard, moveCard, refreshAfterCapture } from './queries'

/**
 * A card the shortcut named (#1018, a half panel since #1287): the account
 * it pays from, saved by « Enregistrer » (its lines still « à confirmer »
 * follow), or « Oublier la carte » (its next payment asks again).
 */
export function CardSheet({
  card,
  accounts,
  onClose,
}: {
  /** null, the panel is closed. */
  card: CaptureCardDto | null
  accounts: readonly AccountDto[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  // Kept while the panel slides away, so it never empties on its way out.
  const [shown, setShown] = useState(card)
  const [accountId, setAccountId] = useState<string | null>(null)
  useEffect(() => {
    if (!card) return
    setShown(card)
    setAccountId(card.accountId)
  }, [card])

  async function done(message: string) {
    onClose()
    await refreshAfterCapture(queryClient)
    toast.success(message)
  }
  const move = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => moveCard(id, to),
    onSuccess: () => done(CAPTURE_WORDS.moved),
    onError: () => toast.error('Impossible de déplacer cette carte.'),
  })
  const forget = useMutation({
    mutationFn: (id: string) => forgetCard(id),
    onSuccess: () => done(CAPTURE_WORDS.forgotten),
    onError: () => toast.error('Impossible d’oublier cette carte.'),
  })

  function save() {
    if (!card || accountId === null) return
    if (accountId === card.accountId) onClose()
    else move.mutate({ id: card.id, to: accountId })
  }

  const name = (card ?? shown)?.name ?? ''
  return (
    <HalfFormSheet
      open={card !== null}
      onClose={onClose}
      title={name}
      description={CAPTURE_WORDS.cardAccount}
      disabled={forget.isPending}
      loading={move.isPending}
      onSubmit={save}
      second={{
        icon: Trash2Icon,
        label: CAPTURE_WORDS.forget,
        variant: 'danger',
        disabled: forget.isPending,
        onClick: () => card && forget.mutate(card.id),
      }}
    >
      <ChoiceList
        label={`Compte de la carte ${name}`}
        value={accountId}
        onChange={setAccountId}
        choices={accounts.map((account) => ({
          id: account.id,
          icon: <AccountTypeBadge type={account.type} />,
          label: account.name,
        }))}
      />
    </HalfFormSheet>
  )
}
