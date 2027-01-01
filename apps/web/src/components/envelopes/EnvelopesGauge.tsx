import { balanceSplit } from '@capi/shared/account-envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import { WalletIcon } from 'lucide-react'
import type { AccountEnvelopesDto } from '#/api/types.gen'
import { ArchFigure } from '#/components/shared'
import { FREE_PALE, shadeColor } from './colors'
import { EnvelopeIcon } from './EnvelopeAvatar'

/**
 * The top of an account's envelopes (the owner's « La jauge », 2027-01-01):
 * what is « libre » in big under the arch of Patrimoine's gauge, an arc per
 * envelope in its shade of blue, « Libre » last in pale grey. Nothing while no
 * envelope holds anything.
 */
export function EnvelopesGauge({ data }: { data: AccountEnvelopesDto }) {
  const split = balanceSplit(data)
  if (!split) return null
  return (
    <ArchFigure
      halo={false}
      className="w-full pt-2 pb-4"
      label={split.label}
      value={formatWholeEuros(split.freeCents)}
      above={<span className="text-muted-foreground">Libre</span>}
      parts={split.parts.map(({ envelope, index, cents }) =>
        envelope
          ? {
              key: envelope.envelopeId,
              value: cents,
              color: shadeColor(index),
              icon: <EnvelopeIcon envelope={envelope} />,
              flat: true,
            }
          : {
              key: 'free',
              value: cents,
              color: FREE_PALE,
              icon: <WalletIcon />,
              pale: true,
              flat: true,
            },
      )}
    />
  )
}
