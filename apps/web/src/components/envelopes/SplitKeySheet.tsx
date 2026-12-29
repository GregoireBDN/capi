import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import {
  changeKey,
  KEY_STEP_BP,
  keyFree,
  keyShares,
} from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import { keyBar } from '@capi/shared/figure-bar'
import { stepWords } from '@capi/shared/step-keys'
import { FigureBar } from '#/components/amount'
import { CardPage, HalfFormSheet, MoneyCard } from '#/components/sheets'
import { EnvelopeAvatar, envelopeBadge, FreeAvatar } from './EnvelopeAvatar'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopesQuery,
  setSplitKey,
} from './queries'
import { StepFigure } from './StepFigure'
import { NARROW_HIDDEN, ValueRows } from './ValueRows'

const STEP = stepWords(formatBasisPoints(KEY_STEP_BP))

const stored = (split: AccountEnvelopesDto) =>
  new Map(split.splitKey.map((share) => [share.envelopeId, share.basisPoints]))

/**
 * « Clé de répartition » (#428; a half panel of plain rows since #1275):
 * each envelope's share of every saving on this account, a row each with
 * its whole name, « Libre » what is left. A row opens its share as a page of
 * the panel (− / + by 5 %, over a bar of all that is shared out, #1691);
 * « Valider » or ‹ goes back to the rows, « Enregistrer » keeps the key. Applied as an offer on each saving, never by itself.
 */
export function SplitKeySheet({
  open,
  onOpenChange,
  split,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  split: AccountEnvelopesDto
}) {
  const queryClient = useQueryClient()
  const all = useQuery({ ...envelopesQuery(), enabled: open })
  const [key, setKey] = useState<Map<string, number>>(new Map())
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setKey(stored(split))
    setOpenId(null)
  }, [open, split])

  // The account's envelopes first, then the others.
  const here = new Set(split.envelopes.map((e) => e.envelopeId))
  const envelopes = [...(all.data ?? [])].sort(
    (a, b) => Number(here.has(b.id)) - Number(here.has(a.id)),
  )
  const free = keyFree(key)
  const changed =
    JSON.stringify(keyShares(key)) !== JSON.stringify(keyShares(stored(split)))

  const save = useMutation({
    mutationFn: () => setSplitKey(split.accountId, { shares: keyShares(key) }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Clé enregistrée')
      onOpenChange(false)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })

  const shown = envelopes.find((envelope) => envelope.id === openId)
  const share = shown ? (key.get(shown.id) ?? 0) : 0
  return (
    <HalfFormSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Clé de répartition"
      description="La part de chaque enveloppe dans ce que vous épargnez sur ce compte"
      unsaved={changed}
      disabled={!changed}
      loading={save.isPending}
      onSubmit={() => save.mutate()}
      page={
        shown && {
          title: shown.name,
          onBack: () => setOpenId(null),
          card: true,
          content: (
            <CardPage onDone={() => setOpenId(null)}>
              <MoneyCard
                id={shown.id}
                badge={envelopeBadge(shown)}
                name={shown.name}
              >
                <StepFigure
                  label={shown.name}
                  value={formatBasisPoints(share)}
                  less={{ label: STEP.less, off: share === 0 }}
                  more={{ label: STEP.more, off: free === 0 }}
                  onStep={(direction) =>
                    setKey(changeKey(key, shown.id, direction * KEY_STEP_BP))
                  }
                />
                <FigureBar
                  bar={keyBar(free)}
                  color="var(--primary)"
                  label="Clé de répartition"
                />
              </MoneyCard>
            </CardPage>
          ),
        }
      }
    >
      {all.data?.length === 0 ? (
        <p className="text-muted-foreground text-[16px]">
          Créez d’abord une enveloppe.
        </p>
      ) : (
        <ValueRows
          label="Parts"
          rows={[
            ...envelopes.map((envelope) => ({
              id: envelope.id,
              icon: (
                <EnvelopeAvatar envelope={envelope} className={NARROW_HIDDEN} />
              ),
              name: envelope.name,
              value: formatBasisPoints(key.get(envelope.id) ?? 0),
              onOpen: () => setOpenId(envelope.id),
            })),
            {
              id: 'free',
              icon: <FreeAvatar className={NARROW_HIDDEN} />,
              name: 'Libre',
              value: formatBasisPoints(free),
            },
          ]}
        />
      )}
    </HalfFormSheet>
  )
}
