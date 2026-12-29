import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { AmountCard, BigAmountField } from '#/components/amount'
import { FORM_SHEET_WHITE_KEY, HalfFormSheet } from '#/components/sheets'
import { likelySource, moveError } from '@capi/shared/envelopes'
import { accountsQuery } from '#/lib/queries'
import { AccountChoice } from './AccountChoice'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  moveEnvelopeMoney,
} from './queries'
import { useFreeByAccount } from './useFreeByAccount'

export type AddOrWithdraw = 'add' | 'withdraw'

/**
 * « Ajouter » / « Retirer » on an envelope's page (#430, the owner: « the
 * account is asked at every gesture »): the amount as the big figure (#1556),
 * « Tout », on the account chosen by itself (the most « libre » to add, the
 * most held to withdraw), a row per account to change it. A move between two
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
  const id = useId()
  const queryClient = useQueryClient()
  const open = mode !== null
  const adding = mode === 'add'
  const [accountId, setAccountId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [tried, setTried] = useState(false)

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
    setTried(false)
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
  const error = moveError(adding, chosen, cents)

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
    <HalfFormSheet
      open={open}
      onClose={onClose}
      title={adding ? 'Ajouter' : 'Retirer'}
      description={
        adding
          ? `Pris sur le « libre ». Le solde ne change pas.`
          : `Rendu au « libre ». Le solde ne change pas.`
      }
      about
      main={
        adding
          ? { icon: PlusIcon, label: 'Ajouter' }
          : { icon: MinusIcon, label: 'Retirer' }
      }
      loading={move.isPending}
      onSubmit={() => {
        setTried(true)
        if (!error) move.mutate()
      }}
    >
      <AmountCard id={`${id}-amount`} error={tried ? error : null}>
        <BigAmountField
          id={`${id}-amount`}
          label="Montant"
          value={amount}
          onValueChange={(typed) => setAmount(typed)}
          error={tried ? error : null}
        />
      </AmountCard>
      <Button
        type="button"
        variant="secondary"
        disabled={available <= 0}
        onClick={() => setAmount(centsToInput(available))}
        className={FORM_SHEET_WHITE_KEY}
      >
        Tout
      </Button>
      <AccountChoice
        accounts={options}
        word={adding ? 'libres' : 'de côté'}
        value={accountId}
        onChange={(next) => {
          setAccountId(next)
          setAmount('')
        }}
      />
    </HalfFormSheet>
  )
}
