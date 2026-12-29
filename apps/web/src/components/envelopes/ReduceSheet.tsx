import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import {
  changeCut,
  cutsLeft,
  cutSteps,
  REDUCE_STEP_CENTS,
} from '@capi/shared/account-envelopes'
import { formatCents } from '@capi/shared/money'
import { cutWords } from '@capi/shared/step-keys'
import { HalfFormSheet } from '#/components/sheets'
import { EnvelopeAvatar } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  moveEnvelopeMoney,
} from './queries'
import { StepFigure } from './StepFigure'
import { NARROW_HIDDEN, ValueRows } from './ValueRows'

/**
 * « Choisir quoi réduire » (#428, proposal 2; a half panel of plain rows
 * since #1275): the balance fell under its envelopes; the owner takes
 * exactly what is missing from the envelopes he picks. A row per envelope
 * with its whole name and what it gives up; it opens that amount as a page
 * of the panel (− / + by 10 €), ‹ goes back to the rows, and only once
 * nothing is left to choose « Réduire » works. Nothing is reduced without
 * him.
 */
export function ReduceSheet({
  open,
  onOpenChange,
  split,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  split: AccountEnvelopesDto
}) {
  const queryClient = useQueryClient()
  const missing = split.shortfallCents
  const [cuts, setCuts] = useState<Map<string, number>>(new Map())
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setCuts(new Map())
    setOpenId(null)
  }, [open])
  const left = cutsLeft(cuts, missing)

  const reduce = useMutation({
    mutationFn: async () => {
      for (const [envelopeId, amountCents] of cuts) {
        if (amountCents <= 0) continue
        await moveEnvelopeMoney({
          accountId: split.accountId,
          fromEnvelopeId: envelopeId,
          toEnvelopeId: null,
          amountCents,
        })
      }
    },
    onSuccess: () => {
      toast.success('Enveloppes réduites')
      onOpenChange(false)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
    onSettled: () => afterEnvelopesChanged(queryClient),
  })

  const held = split.envelopes.filter((e) => e.amountCents > 0)
  const shown = held.find((envelope) => envelope.envelopeId === openId)
  const cut = shown ? (cuts.get(shown.envelopeId) ?? 0) : 0
  const leftText =
    left > 0 ? `Encore ${formatCents(left)} à choisir` : 'Tout est choisi'
  return (
    <HalfFormSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Choisir quoi réduire"
      description="Ce qui manque au solde est repris aux enveloppes choisies"
      unsaved={left !== missing}
      saveLabel="Réduire"
      disabled={left !== 0 || missing === 0}
      loading={reduce.isPending}
      onSubmit={() => reduce.mutate()}
      page={
        shown && {
          title: shown.name,
          onBack: () => setOpenId(null),
          content: (
            <div className="px-4 pt-1 pb-6">
              <StepFigure
                label={shown.name}
                value={formatCents(cut)}
                note={`Repris · ${leftText.toLowerCase()}`}
                {...cutWords(
                  cutSteps(cuts, {
                    id: shown.envelopeId,
                    heldCents: shown.amountCents,
                    missingCents: missing,
                  }),
                  REDUCE_STEP_CENTS,
                  shown.name,
                )}
                onStep={(direction) =>
                  setCuts(
                    changeCut(cuts, {
                      id: shown.envelopeId,
                      heldCents: shown.amountCents,
                      up: direction === 1,
                      missingCents: missing,
                    }),
                  )
                }
              />
            </div>
          ),
        }
      }
    >
      <p className="text-muted-foreground px-1.5 text-[16px] tabular-nums">
        {leftText}
      </p>
      <ValueRows
        label="Enveloppes"
        rows={held.map((envelope) => {
          const taken = cuts.get(envelope.envelopeId) ?? 0
          return {
            id: envelope.envelopeId,
            icon: (
              <EnvelopeAvatar envelope={envelope} className={NARROW_HIDDEN} />
            ),
            name: envelope.name,
            value: taken > 0 ? `−${formatCents(taken)}` : '',
            onOpen: () => setOpenId(envelope.envelopeId),
          }
        })}
      />
    </HalfFormSheet>
  )
}
