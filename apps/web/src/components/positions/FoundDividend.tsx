import { centsToInput, parseAmountToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { beforeTax, withIds } from '@capi/shared/dividend-found'
import { dividendErrors, shortName } from '@capi/shared/positions'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useState } from 'react'
import type { DividendProposalDto } from '#/api/types.gen'
import { MoneySheet } from '#/components/sheets'
import { useModuleQuery } from '#/lib/modules'
import { toast } from '#/lib/toast'
import { titleBadge } from './TitleBadge'
import {
  afterDividendsChanged,
  createDividend,
  foundDividendsQuery,
  refuseDividend,
  takeRefusalBack,
} from './queries'

export type FoundDividend = DividendProposalDto & { id: string }

const UNDO_TOAST_MS = 8_000

/** What the titles held paid, to confirm (#1658), newest first. */
export const useFoundDividends = () =>
  useModuleQuery('investments', {
    ...foundDividendsQuery,
    select: withIds<DividendProposalDto>,
  })

/** « Pas reçu »: never asked again, unless undone from its toast. */
export function useNotReceived() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (found: FoundDividend) => refuseDividend(found),
    onSuccess: async (_, found) => {
      await afterDividendsChanged(queryClient)
      let undone = false
      toast.success(`Pas reçu · ${shortName(found.securityName)}`, {
        duration: UNDO_TOAST_MS,
        action: {
          label: 'Annuler',
          onClick: () => {
            if (undone) return
            undone = true
            void takeRefusalBack(found)
              .then(() => afterDividendsChanged(queryClient))
              .catch(() => toast.error('Impossible d’annuler'))
          },
        },
      })
    },
    onError: () => toast.error('Pas enregistré, réessayez'),
  })
}

/**
 * A dividend found (#1658) opened by « Reçu »: the same panel as one typed by
 * hand, already filled in, its amount before tax to correct.
 */
export function FoundDividendSheet({
  found,
  open,
  onClose,
}: {
  found: FoundDividend
  open: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const today = currentDay()
  const [paidOn, setPaidOn] = useState(found.paidOn)
  const [amount, setAmount] = useState(
    found.amountCents === null ? '' : centsToInput(found.amountCents),
  )
  const errors = dividendErrors({ paidOn, amount }, today)
  const refuse = useNotReceived()
  const save = useMutation({
    mutationFn: () =>
      createDividend(found.accountId, {
        paidOn,
        amountCents: parseAmountToCents(amount)!,
        announcedId: found.announcedId,
      }),
    onSuccess: () => {
      toast.success('Dividende ajouté')
      onClose()
      return afterDividendsChanged(queryClient)
    },
    onError: () => toast.error('Dividende pas enregistré, réessayez'),
  })
  return (
    <MoneySheet
      open={open}
      onClose={onClose}
      title="Dividende trouvé"
      description="Le montant net reçu, d’après l’avis de votre courtier."
      badge={titleBadge({ isin: found.isin, name: found.securityName })}
      name={shortName(found.securityName)}
      gesture="Dividende reçu"
      facts={[beforeTax(found)]}
      amount={{
        label: 'Montant net',
        value: amount,
        onChange: setAmount,
        // Another currency: to type, and empty isn't wrong.
        error: amount.trim() === '' ? undefined : errors.amount,
      }}
      day={{ label: 'Reçu le', value: paidOn, onChange: setPaidOn, today }}
      lists={[]}
      disabled={Object.keys(errors).length > 0 || refuse.isPending}
      loading={save.isPending}
      second={{
        icon: XIcon,
        label: 'Pas reçu',
        name: 'Pas reçu',
        variant: 'secondary',
        onClick: () => refuse.mutate(found, { onSuccess: onClose }),
      }}
      onSubmit={() => save.mutate()}
    />
  )
}
