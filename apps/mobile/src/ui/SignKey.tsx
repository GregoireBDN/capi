import type { AmountSign } from '@capi/shared/amounts'
import { Minus, Plus } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { RoundKey } from '#/ui/RoundKey'
import type { KeyKind } from '#/ui/RoundKey'

/**
 * « − / + » beside an amount typed without its sign (the decimal keyboard
 * has none): money out or money in.
 */
export function SignKey({
  what,
  sign,
  onTurn,
  rest = 'card',
}: {
  /** « Montant », « Solde »: said to VoiceOver. */
  what: string
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
  /** Its look on « + »: `band` on a white card. */
  rest?: KeyKind
}) {
  const out = sign === 'out'
  return (
    <RoundKey
      label={
        out
          ? `${what} négatif, le passer en positif`
          : `${what} positif, le passer en négatif`
      }
      icon={out ? Minus : Plus}
      kind={out ? 'solid' : rest}
      onPress={() => {
        haptic.choice()
        onTurn(out ? 'in' : 'out')
      }}
    />
  )
}
