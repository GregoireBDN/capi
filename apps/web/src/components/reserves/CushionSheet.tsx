import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { ReservesDto } from '#/api/types.gen'
import { ChoiceList } from '#/components/envelopes/ChoiceList'
import { EnvelopeAvatar } from '#/components/envelopes/EnvelopeAvatar'
import { EnvelopeSheet } from '#/components/envelopes/EnvelopeSheet'
import {
  createEnvelope,
  envelopeErrorMessage,
} from '#/components/envelopes/queries'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { CUSHION_MONTHS, cushionTarget } from './format'
import { afterReservesChanged, setReservesCushion } from './queries'

const NEW = 'new'
/** The cushion's look when it is made here. */
const CUSHION = { name: 'Matelas', icon: 'shield', color: '#1baf7a' } as const

/**
 * « Matelas » (#996): which reserve is the safety cushion (filled first),
 * or a new one of three months of expenses.
 */
export function CushionSheet({
  open,
  onClose,
  plan,
}: {
  open: boolean
  onClose: () => void
  plan: ReservesDto
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const target = cushionTarget(plan.averageExpenseCents)
  const [choice, setChoice] = useState<string>(NEW)
  useEffect(() => {
    if (open) setChoice(plan.cushionEnvelopeId ?? NEW)
  }, [open, plan.cushionEnvelopeId])

  const save = useMutation({
    mutationFn: async () => {
      if (choice !== NEW) {
        await setReservesCushion(choice)
        return null
      }
      const envelope = await createEnvelope({
        ...CUSHION,
        ...(target !== null ? { targetCents: target } : {}),
      })
      await setReservesCushion(envelope.id)
      return envelope.id
    },
    onSuccess: async (created) => {
      await afterReservesChanged(queryClient)
      toast.success('Matelas enregistré')
      onClose()
      if (created) {
        void navigate({ to: ROUTES.envelope, params: { envelopeId: created } })
      }
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Matelas"
      actionLabel="Enregistrer"
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    >
      <ChoiceList
        label="Matelas"
        value={choice}
        onChange={setChoice}
        choices={[
          {
            id: NEW,
            icon: (
              <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4">
                <PlusIcon aria-hidden />
              </span>
            ),
            label: `Nouveau · ${CUSHION_MONTHS} mois`,
            value: target !== null ? formatWholeEuros(target) : undefined,
          },
          ...plan.reserves.map((reserve) => ({
            id: reserve.envelopeId,
            icon: <EnvelopeAvatar envelope={reserve} />,
            label: reserve.name,
            value: formatWholeEuros(reserve.totalCents),
          })),
        ]}
      />
    </EnvelopeSheet>
  )
}
