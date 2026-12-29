import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRightIcon, MailIcon, WalletIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { IconDisc } from '@capi/ui'
import { toast } from '#/lib/toast'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { FREE, moveBetweenError } from '@capi/shared/account-envelopes'
import { tooMuch } from '@capi/shared/envelopes'
import { formatCents } from '@capi/shared/money'
import { allOf, envelopeMoveFacts } from '@capi/shared/panel-facts'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api/types.gen'
import type { Choice } from '#/components/shared'
import { MoneySheet } from '#/components/sheets'
import type { MoneyBadge } from '#/components/sheets'
import { FREE_COLOR } from './colors'
import { envelopeBadge, EnvelopeAvatar, FreeAvatar } from './EnvelopeAvatar'
import {
  accountEnvelopesQuery,
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopesQuery,
  moveEnvelopeMoney,
} from './queries'

const LIBRE = {
  id: FREE,
  icon: <FreeAvatar size="sm" />,
  label: 'Libre',
}

/** « De » and « Vers » as rows, « Libre » last. */
function endsOf(
  split: AccountEnvelopesDto | undefined,
  all: readonly EnvelopeSummaryDto[],
  from: string | null,
) {
  const own = split?.envelopes ?? []
  const held = new Map(own.map((e) => [e.envelopeId, e.amountCents]))
  const free = Math.max(0, split?.freeCents ?? 0)
  const sources: Choice[] = [
    ...own.map((e) => ({
      id: e.envelopeId,
      icon: <EnvelopeAvatar envelope={e} size="sm" />,
      label: e.name,
      note: `${formatCents(e.amountCents)} de côté`,
      disabled: e.amountCents <= 0,
    })),
    {
      ...LIBRE,
      note: `${formatCents(split?.freeCents ?? 0)} disponibles`,
      disabled: free <= 0,
    },
  ]
  const targets: Choice[] = [
    ...all
      .filter((e) => e.id !== from)
      .map((e) => ({
        id: e.id,
        icon: <EnvelopeAvatar envelope={e} size="sm" />,
        label: e.name,
        note: held.has(e.id)
          ? `${formatCents(held.get(e.id)!)} de côté`
          : undefined,
      })),
    ...(from === FREE ? [] : [LIBRE]),
  ]
  const available = from === FREE ? free : (held.get(from ?? '') ?? 0)
  return { sources, targets, available }
}

/** What the money leaves, on the panel's card. */
function sourceCard(
  split: AccountEnvelopesDto | undefined,
  from: string | null,
): { name: string; badge: MoneyBadge } {
  const envelope = split?.envelopes.find((e) => e.envelopeId === from)
  if (envelope) return { name: envelope.name, badge: envelopeBadge(envelope) }
  return {
    name: LIBRE.label,
    badge: {
      color: FREE_COLOR,
      children: <WalletIcon aria-hidden strokeWidth={1.9} />,
    },
  }
}

/**
 * « Déplacer » (#428): money moves between an envelope and « libre » or
 * another envelope, on one account; the balance does not change. The card is
 * what it leaves (#1632), the fullest envelope until another is chosen.
 */
export function MoveSheet({
  open,
  onOpenChange,
  accountId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The account the money is on. */
  accountId: string
}) {
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState<string | null>(null)
  const [to, setTo] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  useEffect(() => {
    if (!open) return
    setPicked(null)
    setTo(null)
    setAmount('')
  }, [open])

  const split = useQuery({ ...accountEnvelopesQuery(accountId), enabled: open })
  const all = useQuery({ ...envelopesQuery(), enabled: open })
  // The envelopes come largest first.
  const from = picked ?? firstHeld(split.data)
  const { sources, targets, available } = endsOf(
    split.data,
    all.data ?? [],
    from,
  )
  const cents = parseEurosToCents(amount)
  const error = moveBetweenError({ from, to, cents, availableCents: available })

  const move = useMutation({
    mutationFn: () =>
      moveEnvelopeMoney({
        accountId,
        fromEnvelopeId: from === FREE ? null : from,
        toEnvelopeId: to === FREE ? null : to,
        amountCents: cents!,
      }),
    onSuccess: async () => {
      await afterEnvelopesChanged(queryClient)
      toast.success('Argent déplacé')
      onOpenChange(false)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })

  return (
    <MoneySheet
      open={open}
      onClose={() => onOpenChange(false)}
      title="Déplacer"
      description="Le solde du compte ne change pas."
      {...sourceCard(split.data, from)}
      facts={envelopeMoveFacts(
        'move',
        { cents: available, free: from === FREE },
        cents,
      )}
      amount={{
        label: 'Montant',
        value: amount,
        onChange: setAmount,
        error: split.data
          ? (tooMuch(cents, available) ?? undefined)
          : undefined,
        shortcut: {
          label: allOf('move', available),
          disabled: available <= 0,
          onClick: () => setAmount(centsToInput(available)),
        },
      }}
      lists={[
        {
          label: 'De',
          value: from,
          onChange: (next) => {
            setPicked(next)
            if (next === to) setTo(null)
          },
          choices: sources,
        },
        {
          label: 'Vers',
          value: to,
          none: {
            id: null,
            hint: 'Choisir une enveloppe',
            icon: (
              <IconDisc size="lg">
                <MailIcon />
              </IconDisc>
            ),
          },
          onChange: setTo,
          choices: targets,
        },
      ]}
      main={{ icon: ArrowLeftRightIcon, label: 'Déplacer' }}
      disabled={error !== null}
      loading={move.isPending}
      onSubmit={() => move.mutate()}
    />
  )
}

/** The fullest envelope of the account, « Libre » when none holds anything. */
function firstHeld(split: AccountEnvelopesDto | undefined): string {
  const fullest = split?.envelopes.find((e) => e.amountCents > 0)
  return fullest?.envelopeId ?? FREE
}
