import { Badge, ItemRow } from '@capi/ui'
import type { CryptoImportHoldingDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { formatQuantity } from '@capi/shared/crypto-format'

/** A coin of an exchange file's preview: what it holds, what it cost. */
export function HoldingLine({ holding }: { holding: CryptoImportHoldingDto }) {
  return (
    <li>
      <ItemRow
        className="px-0"
        title={
          <>
            {holding.symbol}
            {holding.name && (
              <span className="text-muted-foreground font-normal">
                {' '}
                · {holding.name}
              </span>
            )}
          </>
        }
        subtitle={
          holding.status === 'negative' ? (
            <Badge variant="warning" outline>
              Historique incomplet
            </Badge>
          ) : holding.status === 'unmapped' ? (
            <Badge variant="warning" outline>
              Sans cours
            </Badge>
          ) : undefined
        }
        amount={
          <span className="font-normal">
            {formatQuantity(holding.quantity)}
          </span>
        }
        amountNote={
          <span className="text-muted-foreground">
            {holding.investedCents === null
              ? 'Investi inconnu'
              : `Investi ${formatCents(holding.investedCents)}`}
          </span>
        }
      />
    </li>
  )
}
