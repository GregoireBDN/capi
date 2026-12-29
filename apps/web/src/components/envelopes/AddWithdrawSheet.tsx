import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { MoneySheet } from '#/components/sheets'
import { likelySource, moveError, typedMoveError } from '@capi/shared/envelopes'
import { addedFacts, allOf, leftFacts } from '@capi/shared/panel-facts'
import { accountsQuery } from '#/lib/queries'
import { accountChoices } from './AccountChoice'
import { envelopeBadge } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  moveEnvelopeMoney,
} from './queries'
import { useFreeByAccount } from './useFreeByAccount'

export type AddOrWithdraw = 'add' | 'withdraw'

/**
 * « Ajouter » / « Retirer » on an envelope's page (#430, the owner: « the
 * account is asked at every gesture »): the envelope on its card with the
 * amount, « Tout », and its total after (#1632); under it the account, chosen
 * by itself (the most to add, the most held to withdraw). A move between two
 * envelopes stays on the account's page (`MoveSheet`).
 */
export function AddWithdrawSheet({
  mode,
  onClose,
  envelope,
}: {
  mode: AddOrWithdraw | null
  onClose: () => void
  envelope: EnvelopeDetailDto
}) {
  const queryClient = useQueryClient()
  const open = mode !== null
  const adding = mode === 'add'
  const [accountId, setAccountId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')

  const accounts = useQuery({ ...accountsQuery, enabled: open })
  const free = useFreeByAccount(open && adding)
  const options = adding
    ? free.accounts
    : envelope.accounts
        .filter((a) => a.amountCents > 0)
        .map((a) => ({
          accountId: a.accountId,
          name: a.accountName,
          type: accounts.data?.find((b) => b.id === a.accountId)?.type,
          cents: a.amountCents,
        }))
  const best = likelySource(options)
  const ready = !adding || free.ready

  useEffect(() => {
    if (!open) return
    setAccountId(null)
    setAmount('')
  }, [open, mode])
  // Chosen by itself once the amounts are known.
  useEffect(() => {
    if (open && accountId === null && ready && best) {
      setAccountId(best.accountId)
    }
  }, [open, accountId, ready, best])

  const chosen = options.find((o) => o.accountId === accountId)
  const available = chosen?.cents ?? 0
  const cents = parseEurosToCents(amount)

  const move = useMutation({
    mutationFn: () =>
      moveEnvelopeMoney({
        accountId: accountId!,
        fromEnvelopeId: adding ? null : envelope.id,
        toEnvelopeId: adding ? envelope.id : null,
        amountCents: cents!,
      }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success(adding ? 'Ajouté' : 'Retiré')
      onClose()
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })

  return (
    <MoneySheet
      open={open}
      onClose={onClose}
      title={adding ? 'Ajouter' : 'Retirer'}
      description={`${adding ? 'À' : 'De'} ${envelope.name}. Le solde du compte ne change pas.`}
      badge={envelopeBadge(envelope)}
      name={envelope.name}
      facts={(adding ? addedFacts : leftFacts)(envelope.totalCents, cents)}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setAmount,
        before: adding ? '+' : '−',
        error: ready
          ? (typedMoveError(adding, chosen, cents) ?? undefined)
          : undefined,
        shortcut: {
          label: allOf(available),
          disabled: available <= 0,
          onClick: () => setAmount(centsToInput(available)),
        },
      }}
      lists={
        options.length > 0
          ? [
              {
                label: 'Compte',
                value: accountId,
                onChange: (next) => {
                  setAccountId(next)
                  setAmount('')
                },
                choices: accountChoices(
                  options,
                  adding ? 'disponibles' : 'de côté',
                ),
              },
            ]
          : []
      }
      main={
        adding
          ? { icon: PlusIcon, label: 'Ajouter' }
          : { icon: MinusIcon, label: 'Retirer' }
      }
      disabled={!ready || moveError(adding, chosen, cents) !== null}
      loading={move.isPending}
      onSubmit={() => move.mutate()}
    />
  )
}
