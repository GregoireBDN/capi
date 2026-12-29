import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountEnvelopeDto, AccountEnvelopesDto } from '#/api/types.gen'
import {
  changeCut,
  cutsLeft,
  cutSteps,
  REDUCE_STEP_CENTS,
} from '@capi/shared/account-envelopes'
import { takeMissing } from '@capi/shared/amount-shortcut'
import { cutBar } from '@capi/shared/figure-bar'
import { formatBudgetAmount, formatCents } from '@capi/shared/money'
import { cutWords } from '@capi/shared/step-keys'
import { FigureBar } from '#/components/amount'
import {
  CardPage,
  HalfFormSheet,
  MoneyCard,
  WithShortcut,
} from '#/components/sheets'
import { EnvelopeAvatar, envelopeBadge } from './EnvelopeAvatar'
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
 * of the panel (− / + by 10 €, or all that is missing at once, #1691);
 * « Valider » or ‹ goes back to the rows, and only once nothing is left to
 * choose « Réduire » works. Nothing is reduced without him.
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
          card: true,
          content: (
            <CardPage onDone={() => setOpenId(null)}>
              <CutCard
                envelope={shown}
                cuts={cuts}
                missingCents={missing}
                onCuts={setCuts}
              />
            </CardPage>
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

/**
 * What one envelope gives up (#1691): the amount between − and +, one key
 * that takes the rest from it, and a bar of what is found so far among all
 * that is missing.
 */
function CutCard({
  envelope,
  cuts,
  missingCents,
  onCuts,
}: {
  envelope: AccountEnvelopeDto
  cuts: Map<string, number>
  missingCents: number
  onCuts: (cuts: Map<string, number>) => void
}) {
  const { envelopeId: id, amountCents: heldCents, name } = envelope
  const cutCents = cuts.get(id) ?? 0
  const leftCents = cutsLeft(cuts, missingCents)
  const of = { id, heldCents, missingCents }
  return (
    <MoneyCard
      id={id}
      badge={envelopeBadge(envelope)}
      name={name}
      gesture="À reprendre"
    >
      <WithShortcut
        shortcut={takeMissing({ heldCents, cutCents, leftCents })}
        onPress={(cents) => onCuts(new Map(cuts).set(id, cents))}
        bar={
          <FigureBar
            bar={cutBar(missingCents, leftCents)}
            color="var(--primary)"
            label="Somme à trouver"
          />
        }
      >
        <StepFigure
          label={name}
          value={formatBudgetAmount(cutCents)}
          {...cutWords(cutSteps(cuts, of), REDUCE_STEP_CENTS, name)}
          onStep={(by) => onCuts(changeCut(cuts, { ...of, up: by === 1 }))}
        />
      </WithShortcut>
    </MoneyCard>
  )
}
