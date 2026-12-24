import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { EnvelopeAvatar, FreeAvatar } from './EnvelopeAvatar'
import { EnvelopeSheet } from './EnvelopeSheet'
import {
  changeKey,
  KEY_EXAMPLE_CENTS,
  KEY_STEP_BP,
  keyExample,
  keyExampleFree,
  keyFree,
  keyShares,
} from '@capi/shared/account-envelopes'
import { formatBasisPoints } from '@capi/shared/envelopes'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopesQuery,
  setSplitKey,
} from './queries'

/**
 * « Clé de répartition » (#428): each envelope's share of every saving on
 * this account, − / + by 5 %, « Libre » what is left. Applied as an offer
 * on each saving, never by itself.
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

  useEffect(() => {
    if (!open) return
    setKey(new Map(split.splitKey.map((k) => [k.envelopeId, k.basisPoints])))
  }, [open, split])

  // The account's envelopes first, then the others.
  const here = new Set(split.envelopes.map((e) => e.envelopeId))
  const envelopes = [...(all.data ?? [])].sort(
    (a, b) => Number(here.has(b.id)) - Number(here.has(a.id)),
  )
  const free = keyFree(key)
  const change = (envelopeId: string, delta: number) =>
    setKey(changeKey(key, envelopeId, delta))

  const save = useMutation({
    mutationFn: () => setSplitKey(split.accountId, { shares: keyShares(key) }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Clé enregistrée')
      onOpenChange(false)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })

  return (
    <EnvelopeSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Clé de répartition"
      description={`Pour ${formatWholeEuros(KEY_EXAMPLE_CENTS)} épargnés sur ce compte`}
      actionLabel="Enregistrer"
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    >
      <ul
        className="card-surface rounded-card space-y-1 py-1"
        aria-label="Parts"
      >
        {envelopes.map((envelope) => {
          const bp = key.get(envelope.id) ?? 0
          return (
            <li key={envelope.id} className="flex items-center gap-2.5 p-2.5">
              <EnvelopeAvatar envelope={envelope} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {envelope.name}
                </span>
                <span className="text-muted-foreground block text-xs tabular-nums">
                  {formatWholeEuros(keyExample(bp))}
                </span>
              </span>
              <Button
                type="button"
                variant="secondary"
                outline
                iconOnly
                aria-label={`Moins pour ${envelope.name}`}
                disabled={bp === 0}
                onClick={() => change(envelope.id, -KEY_STEP_BP)}
              >
                <MinusIcon />
              </Button>
              <span className="w-12 text-center text-sm font-semibold tabular-nums">
                {formatBasisPoints(bp)}
              </span>
              <Button
                type="button"
                variant="secondary"
                outline
                iconOnly
                aria-label={`Plus pour ${envelope.name}`}
                disabled={free === 0}
                onClick={() => change(envelope.id, KEY_STEP_BP)}
              >
                <PlusIcon />
              </Button>
            </li>
          )
        })}
        <li className="flex items-center gap-2.5 p-2.5">
          <FreeAvatar size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Libre</span>
            <span className="text-muted-foreground block text-xs tabular-nums">
              {formatWholeEuros(keyExampleFree(key))}
            </span>
          </span>
          <span className="w-[calc(2*2.75rem+3rem+1rem)] text-center text-sm font-semibold tabular-nums">
            {formatBasisPoints(free)}
          </span>
        </li>
      </ul>
      {envelopes.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Créez d’abord une enveloppe.
        </p>
      )}
    </EnvelopeSheet>
  )
}
